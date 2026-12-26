-- Keep the execution-asset staleness trigger generic without resolving fields
-- that do not exist on the table that fired it.
create or replace function public.stale_campaign_execution_assets_for_dependency()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_new jsonb := pg_catalog.to_jsonb(new);
  v_old jsonb := pg_catalog.to_jsonb(old);
begin
  if tg_table_name = 'campaign_pilot_brain_builds' then
    if v_new ->> 'status' = 'READY' then
      update public.campaign_execution_assets
      set lifecycle_state = 'STALE',
          stale_at = coalesce(stale_at, now()),
          stale_reason = coalesce(stale_reason, 'CAMPAIGN_BRAIN_CHANGED'),
          updated_at = now()
      where campaign_pilot_id = (v_new ->> 'campaign_pilot_id')::uuid
        and brain_build_id <> (v_new ->> 'id')::uuid
        and lifecycle_state <> 'STALE';
    elsif v_old ->> 'status' = 'READY'
      and v_new ->> 'status' <> 'READY'
    then
      update public.campaign_execution_assets
      set lifecycle_state = 'STALE',
          stale_at = coalesce(stale_at, now()),
          stale_reason = coalesce(stale_reason, 'CAMPAIGN_BRAIN_CHANGED'),
          updated_at = now()
      where brain_build_id = (v_new ->> 'id')::uuid
        and lifecycle_state <> 'STALE';
    end if;
  elsif tg_table_name = 'campaign_creative_foundation_snapshots' then
    if v_new ->> 'status' <> 'READY'
      or v_new ->> 'snapshot_hash' is distinct from v_old ->> 'snapshot_hash'
    then
      update public.campaign_execution_assets
      set lifecycle_state = 'STALE',
          stale_at = coalesce(stale_at, now()),
          stale_reason = coalesce(stale_reason, 'FOUNDATION_CHANGED'),
          updated_at = now()
      where foundation_snapshot_id = (v_new ->> 'id')::uuid
        and lifecycle_state <> 'STALE';
    end if;
  elsif tg_table_name = 'campaign_art_directions' then
    if v_new ->> 'status' = 'READY_FOR_KEY_VISUALS'
      and v_old ->> 'status' is distinct from 'READY_FOR_KEY_VISUALS'
    then
      update public.campaign_execution_assets
      set lifecycle_state = 'STALE',
          stale_at = coalesce(stale_at, now()),
          stale_reason = coalesce(stale_reason, 'ART_DIRECTION_CHANGED'),
          updated_at = now()
      where campaign_pilot_id = (v_new ->> 'campaign_pilot_id')::uuid
        and art_direction_id <> (v_new ->> 'id')::uuid
        and lifecycle_state <> 'STALE';
    elsif v_new ->> 'status' <> 'READY_FOR_KEY_VISUALS'
      or v_new ->> 'content_hash' is distinct from v_old ->> 'content_hash'
    then
      update public.campaign_execution_assets
      set lifecycle_state = 'STALE',
          stale_at = coalesce(stale_at, now()),
          stale_reason = coalesce(stale_reason, 'ART_DIRECTION_CHANGED'),
          updated_at = now()
      where art_direction_id = (v_new ->> 'id')::uuid
        and lifecycle_state <> 'STALE';
    end if;
  elsif tg_table_name = 'campaign_key_visual_concepts' then
    update public.campaign_execution_assets
    set lifecycle_state = 'STALE',
        stale_at = coalesce(stale_at, now()),
        stale_reason = coalesce(stale_reason, 'KEY_VISUAL_SELECTION_CHANGED'),
        updated_at = now()
    where campaign_pilot_id = (v_new ->> 'campaign_pilot_id')::uuid
      and lifecycle_state <> 'STALE';
  elsif tg_table_name = 'campaign_key_visual_moodboards' then
    if v_new ->> 'status' = 'READY_FOR_PROPOSAL'
      and v_old ->> 'status' is distinct from 'READY_FOR_PROPOSAL'
    then
      update public.campaign_execution_assets
      set lifecycle_state = 'STALE',
          stale_at = coalesce(stale_at, now()),
          stale_reason = coalesce(stale_reason, 'MOODBOARD_CHANGED'),
          updated_at = now()
      where campaign_pilot_id = (v_new ->> 'campaign_pilot_id')::uuid
        and moodboard_id <> (v_new ->> 'id')::uuid
        and lifecycle_state <> 'STALE';
    elsif v_new ->> 'status' <> 'READY_FOR_PROPOSAL'
      or v_new ->> 'evaluation_state' is distinct from v_old ->> 'evaluation_state'
      or v_new ->> 'manifest_hash' is distinct from v_old ->> 'manifest_hash'
    then
      update public.campaign_execution_assets
      set lifecycle_state = 'STALE',
          stale_at = coalesce(stale_at, now()),
          stale_reason = coalesce(stale_reason, 'MOODBOARD_CHANGED'),
          updated_at = now()
      where moodboard_id = (v_new ->> 'id')::uuid
        and lifecycle_state <> 'STALE';
    end if;
  end if;

  return new;
end;
$$;

-- Section reflection may target a saved alternative. The exact row, Brief,
-- section and content hash remain authoritative; selection is a product choice,
-- not an evaluation-integrity requirement.
create or replace function public.enforce_campaign_creative_agent_run_scope()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_brain_build_id uuid;
  v_vector_store_id text;
  v_rule_version text;
  v_rule_content_hash text;
  v_direction public.campaign_creative_directions%rowtype;
  v_snapshot public.campaign_creative_foundation_snapshots%rowtype;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.campaign_pilot_id::text, 0));

  if not exists (
    select 1
    from public.campaign_creative_briefs as brief
    where brief.id = new.creative_brief_id
      and brief.campaign_pilot_id = new.campaign_pilot_id
  ) then
    raise exception using errcode = '23514', message = 'Creative Agent run scope is invalid.';
  end if;

  select applicable.brain_build_id, applicable.vector_store_id
    into v_brain_build_id, v_vector_store_id
  from public.get_current_applicable_campaign_brain_build(
    new.campaign_pilot_id
  ) as applicable;
  if v_brain_build_id is null
     or new.brain_build_id <> v_brain_build_id
     or new.campaign_vector_store_id <> v_vector_store_id then
    raise exception using errcode = '23514', message = 'Creative Agent run Campaign Brain is not applicable.';
  end if;

  select rule.version, rule.content_hash
    into v_rule_version, v_rule_content_hash
  from public.campaign_creative_foundation_rule_versions as rule
  where rule.is_current = true;
  if v_rule_version is null
     or new.rule_version <> v_rule_version
     or new.rule_content_hash <> v_rule_content_hash then
    raise exception using errcode = '23514', message = 'Creative Agent run rule provenance is not current.';
  end if;

  if new.agent_kind = 'BRAINSTORMER' then
    if new.section_key is null
       or new.target_foundation_snapshot_id is not null then
      raise exception using errcode = '23514', message = 'Brainstormer requires one active Foundation section.';
    end if;
  elsif new.section_key is null then
    if new.target_foundation_snapshot_id is null
       or new.target_direction_id is not null then
      raise exception using errcode = '23514', message = 'Full Evaluator runs require one immutable Foundation Snapshot.';
    end if;
  elsif new.target_direction_id is null
     or new.target_foundation_snapshot_id is not null then
    raise exception using errcode = '23514', message = 'Section Evaluator runs require one persisted Creative Direction.';
  end if;

  if new.previous_response_id is not null and not exists (
    select 1
    from public.campaign_creative_agent_runs as previous_run
    where previous_run.openai_response_id = new.previous_response_id
      and previous_run.campaign_pilot_id = new.campaign_pilot_id
      and previous_run.creative_brief_id = new.creative_brief_id
      and previous_run.brain_build_id = new.brain_build_id
      and previous_run.campaign_vector_store_id = new.campaign_vector_store_id
      and previous_run.rule_version = new.rule_version
      and previous_run.rule_content_hash = new.rule_content_hash
      and previous_run.rule_vector_store_id is not distinct from new.rule_vector_store_id
      and previous_run.agent_kind = new.agent_kind
      and previous_run.section_key is not distinct from new.section_key
      and previous_run.status = 'COMPLETED'
  ) then
    raise exception using errcode = '23514', message = 'Creative Agent response chain is stale.';
  end if;

  if new.target_direction_id is not null then
    select direction.* into v_direction
    from public.campaign_creative_directions as direction
    where direction.id = new.target_direction_id
      and direction.creative_brief_id = new.creative_brief_id
      and direction.section_key = new.section_key
    for update;
    if not found
       or new.input_direction_content_hash is distinct from
         public.campaign_creative_direction_content_hash(
           v_direction.title,
           v_direction.content
         ) then
      raise exception using errcode = '23514', message = 'Creative Agent run Direction input changed.';
    end if;
  end if;

  if new.target_foundation_snapshot_id is not null then
    select snapshot.* into v_snapshot
    from public.campaign_creative_foundation_snapshots as snapshot
    where snapshot.id = new.target_foundation_snapshot_id
      and snapshot.campaign_pilot_id = new.campaign_pilot_id
      and snapshot.creative_brief_id = new.creative_brief_id
      and snapshot.status = 'READY'
    for update;
    if not found
       or new.input_foundation_snapshot_hash is distinct from v_snapshot.snapshot_hash
       or new.brain_build_id <> v_snapshot.brain_build_id
       or new.campaign_vector_store_id <> v_snapshot.brain_vector_store_id
       or new.rule_version <> v_snapshot.rule_version
       or new.rule_content_hash <> v_snapshot.rule_content_hash then
      raise exception using errcode = '23514', message = 'Creative Agent Foundation Snapshot input changed.';
    end if;
  end if;

  if exists (
    select 1
    from pg_catalog.jsonb_array_elements(new.evidence_refs) as evidence(value)
    where pg_catalog.jsonb_typeof(evidence.value) <> 'object'
       or nullif(evidence.value ->> 'fileId', '') is null
       or not exists (
         select 1
         from public.campaign_pilot_brain_build_inputs as input
         where input.brain_build_id = new.brain_build_id
           and input.ingestion_status = 'READY'
           and input.openai_file_id = evidence.value ->> 'fileId'
       )
  ) then
    raise exception using errcode = '23514', message = 'Creative Agent evidence is outside the Campaign Brain snapshot.';
  end if;

  return new;
end;
$$;

revoke all on function public.stale_campaign_execution_assets_for_dependency()
from public, anon, authenticated, authenticator, service_role;
revoke all on function public.enforce_campaign_creative_agent_run_scope()
from public, anon, authenticated, authenticator, service_role;

notify pgrst, 'reload schema';
