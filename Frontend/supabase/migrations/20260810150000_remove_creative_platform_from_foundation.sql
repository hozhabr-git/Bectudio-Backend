-- Retire CREATIVE_PLATFORM from the active Creative Foundation contract.
-- Historical rows and seven-item snapshots remain immutable audit records.

create or replace function public.enforce_campaign_creative_active_direction_key()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if new.section_key not in (
    'BIG_IDEA','CAMPAIGN_THEME','BRAND_NARRATIVE','STORYTELLING',
    'MESSAGING_HIERARCHY','CREATIVE_TERRITORIES'
  ) and new.origin <> 'LEGACY' then
    raise exception using
      errcode = '23514',
      message = 'New Creative Directions require an active Creative Foundation section.';
  end if;
  return new;
end;
$$;

create or replace function public.enforce_campaign_creative_active_agent_section()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if new.section_key is not null and new.section_key not in (
    'BIG_IDEA','CAMPAIGN_THEME','BRAND_NARRATIVE','STORYTELLING',
    'MESSAGING_HIERARCHY','CREATIVE_TERRITORIES'
  ) then
    raise exception using
      errcode = '23514',
      message = 'Creative Agent runs require an active Creative Foundation section.';
  end if;
  return new;
end;
$$;

create trigger campaign_creative_agent_runs_active_section
before insert on public.campaign_creative_agent_runs
for each row execute function public.enforce_campaign_creative_active_agent_section();

create or replace function public.mark_campaign_creative_direction_ready_atomic(
  p_campaign_pilot_id uuid,
  p_creative_brief_id uuid,
  p_section_key text,
  p_direction_id uuid,
  p_ready_by uuid
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_direction public.campaign_creative_directions%rowtype;
  v_brain_build_id uuid;
  v_brain_vector_store_id text;
  v_rule_version text;
  v_rule_content_hash text;
  v_content_hash text;
  v_existing_id uuid;
  v_now timestamptz := now();
begin
  if p_campaign_pilot_id is null or p_creative_brief_id is null
     or p_direction_id is null or p_ready_by is null or p_section_key is null
     or p_section_key not in (
       'BIG_IDEA','CAMPAIGN_THEME','BRAND_NARRATIVE','STORYTELLING',
       'MESSAGING_HIERARCHY','CREATIVE_TERRITORIES'
     ) then
    raise exception using errcode = '22023', message = 'Creative Direction readiness is incomplete.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_campaign_pilot_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended(p_creative_brief_id::text || ':' || p_section_key, 0));
  perform 1 from public.campaign_creative_briefs
    where id = p_creative_brief_id and campaign_pilot_id = p_campaign_pilot_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creative Foundation was not found.'; end if;
  perform 1 from public.users_profile where id = p_ready_by;
  if not found then raise exception using errcode = 'P0002', message = 'Creative Direction ready actor was not found.'; end if;

  select direction.* into v_direction from public.campaign_creative_directions as direction
  where direction.id = p_direction_id and direction.creative_brief_id = p_creative_brief_id
    and direction.section_key = p_section_key and direction.is_selected = true for update;
  if not found then raise exception using errcode = '23514', message = 'Only the selected Creative Direction can be readied.'; end if;

  select applicable.brain_build_id, applicable.vector_store_id
    into v_brain_build_id, v_brain_vector_store_id
  from public.get_current_applicable_campaign_brain_build(p_campaign_pilot_id) as applicable;
  if v_brain_build_id is null then raise exception using errcode = '23514', message = 'An applicable READY Campaign Brain is required.'; end if;
  select rule.version, rule.content_hash into v_rule_version, v_rule_content_hash
  from public.campaign_creative_foundation_rule_versions as rule where rule.is_current = true;
  if v_rule_version is null then raise exception using errcode = '23514', message = 'A current Creative Foundation rule version is required.'; end if;

  if v_direction.origin = 'COPILOT' and not exists (
    select 1 from public.campaign_creative_messages as message
    join public.campaign_creative_agent_runs as run on run.id = message.agent_run_id
    where message.id = v_direction.source_message_id and message.role = 'ASSISTANT'
      and run.agent_kind = 'BRAINSTORMER' and run.brain_build_id = v_brain_build_id
      and run.campaign_vector_store_id = v_brain_vector_store_id
      and run.rule_version = v_rule_version and run.rule_content_hash = v_rule_content_hash
      and run.status = 'COMPLETED' and run.evidence_status = 'SUFFICIENT'
      and pg_catalog.jsonb_array_length(run.evidence_refs) > 0 and message.sources = run.evidence_refs
  ) then raise exception using errcode = '23514', message = 'Copilot Direction provenance does not match the current Campaign Brain.'; end if;

  v_content_hash := public.campaign_creative_direction_content_hash(v_direction.title, v_direction.content);
  select readiness.id into v_existing_id from public.campaign_creative_direction_readiness as readiness
  where readiness.creative_brief_id = p_creative_brief_id and readiness.section_key = p_section_key
    and readiness.direction_id = p_direction_id and readiness.brain_build_id = v_brain_build_id
    and readiness.brain_vector_store_id = v_brain_vector_store_id and readiness.rule_version = v_rule_version
    and readiness.rule_content_hash = v_rule_content_hash and readiness.direction_content_hash = v_content_hash
    and readiness.readiness_state = 'READY_FOR_VISUAL_DEVELOPMENT' for update;
  if v_existing_id is not null then return v_existing_id; end if;

  update public.campaign_creative_direction_readiness as readiness
  set readiness_state = 'STALE', stale_at = v_now, stale_reason = 'Superseded by a new human readiness confirmation.'
  where readiness.creative_brief_id = p_creative_brief_id and readiness.section_key = p_section_key
    and readiness.readiness_state = 'READY_FOR_VISUAL_DEVELOPMENT';
  insert into public.campaign_creative_direction_readiness (
    creative_brief_id, section_key, direction_id, brain_build_id, brain_vector_store_id,
    rule_version, rule_content_hash, direction_content_hash, readiness_state, ready_by, ready_at
  ) values (
    p_creative_brief_id, p_section_key, p_direction_id, v_brain_build_id, v_brain_vector_store_id,
    v_rule_version, v_rule_content_hash, v_content_hash, 'READY_FOR_VISUAL_DEVELOPMENT', p_ready_by, v_now
  ) returning id into v_existing_id;
  return v_existing_id;
end;
$$;

create or replace function public.create_campaign_creative_foundation_snapshot_atomic(
  p_campaign_pilot_id uuid,
  p_creative_brief_id uuid,
  p_created_by uuid
)
returns table (foundation_snapshot_id uuid, snapshot_version integer, snapshot_hash text, reused_existing_snapshot boolean)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_section_keys constant text[] := array[
    'BIG_IDEA','CAMPAIGN_THEME','BRAND_NARRATIVE','STORYTELLING',
    'MESSAGING_HIERARCHY','CREATIVE_TERRITORIES'
  ];
  v_brain_build_id uuid; v_brain_vector_store_id text; v_brain_inputs jsonb;
  v_rule_version text; v_rule_content_hash text; v_items jsonb; v_item_count integer;
  v_found_section_keys text[]; v_snapshot_payload jsonb; v_snapshot_hash text;
  v_snapshot_id uuid; v_snapshot_version integer; v_section_key text;
begin
  if p_campaign_pilot_id is null or p_creative_brief_id is null or p_created_by is null then
    raise exception using errcode = '22023', message = 'Creative Foundation Snapshot metadata is incomplete.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_campaign_pilot_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended(p_creative_brief_id::text, 0));
  foreach v_section_key in array v_section_keys loop
    perform pg_advisory_xact_lock(hashtextextended(p_creative_brief_id::text || ':' || v_section_key, 0));
  end loop;
  perform 1 from public.campaign_creative_briefs as brief
    where brief.id = p_creative_brief_id and brief.campaign_pilot_id = p_campaign_pilot_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creative Foundation was not found.'; end if;
  perform 1 from public.users_profile where id = p_created_by;
  if not found then raise exception using errcode = 'P0002', message = 'Creative Foundation Snapshot actor was not found.'; end if;

  select applicable.brain_build_id, applicable.vector_store_id into v_brain_build_id, v_brain_vector_store_id
  from public.get_current_applicable_campaign_brain_build(p_campaign_pilot_id) as applicable;
  if v_brain_build_id is null then raise exception using errcode = '23514', message = 'An applicable READY Campaign Brain is required.'; end if;
  select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'document_type', input.document_type, 'document_version_id', input.document_version_id,
    'file_id', input.file_id, 'openai_file_id', input.openai_file_id, 'vector_store_file_id', input.vector_store_file_id
  ) order by pg_catalog.array_position(array['CLIENT_BRIEF','RESEARCH_REPORT','STRATEGIC_DIAGNOSIS','CAMPAIGN_STRATEGY','MEDIA_PLAN']::text[], input.document_type))
  into v_brain_inputs from public.campaign_pilot_brain_build_inputs as input
  where input.brain_build_id = v_brain_build_id and input.ingestion_status = 'READY';
  if v_brain_inputs is null or pg_catalog.jsonb_array_length(v_brain_inputs) <> 5 then raise exception using errcode = '23514', message = 'Campaign Brain input provenance is incomplete.'; end if;
  select rule.version, rule.content_hash into v_rule_version, v_rule_content_hash
  from public.campaign_creative_foundation_rule_versions as rule where rule.is_current = true;
  if v_rule_version is null then raise exception using errcode = '23514', message = 'A current Creative Foundation rule version is required.'; end if;

  select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'section_key', direction.section_key, 'direction_id', direction.id, 'readiness_id', readiness.id,
    'title', direction.title, 'content', direction.content, 'content_hash', readiness.direction_content_hash,
    'origin', direction.origin, 'development_state', direction.development_state,
    'source_message_id', direction.source_message_id, 'agent_run_id', run.id,
    'evidence_refs', coalesce(message.sources, '[]'::jsonb), 'ready_by', readiness.ready_by, 'ready_at', readiness.ready_at,
    'rule_version', readiness.rule_version, 'rule_content_hash', readiness.rule_content_hash,
    'prompt_id', run.prompt_id, 'prompt_version', run.prompt_version, 'model', run.model
  ) order by pg_catalog.array_position(v_section_keys, direction.section_key)), count(*),
  pg_catalog.array_agg(direction.section_key order by pg_catalog.array_position(v_section_keys, direction.section_key))
  into v_items, v_item_count, v_found_section_keys
  from public.campaign_creative_directions as direction
  join public.campaign_creative_direction_readiness as readiness
    on readiness.creative_brief_id = direction.creative_brief_id and readiness.section_key = direction.section_key
    and readiness.direction_id = direction.id and readiness.readiness_state = 'READY_FOR_VISUAL_DEVELOPMENT'
  left join public.campaign_creative_messages as message on message.id = direction.source_message_id
  left join public.campaign_creative_agent_runs as run on run.id = message.agent_run_id
  where direction.creative_brief_id = p_creative_brief_id and direction.section_key = any(v_section_keys)
    and direction.is_selected = true and readiness.brain_build_id = v_brain_build_id
    and readiness.brain_vector_store_id = v_brain_vector_store_id and readiness.rule_version = v_rule_version
    and readiness.rule_content_hash = v_rule_content_hash
    and readiness.direction_content_hash = public.campaign_creative_direction_content_hash(direction.title, direction.content)
    and (direction.origin <> 'COPILOT' or (run.id is not null and run.agent_kind = 'BRAINSTORMER'
      and run.brain_build_id = v_brain_build_id and run.campaign_vector_store_id = v_brain_vector_store_id
      and run.rule_version = v_rule_version and run.rule_content_hash = v_rule_content_hash
      and run.status = 'COMPLETED' and run.evidence_status = 'SUFFICIENT'
      and pg_catalog.jsonb_array_length(run.evidence_refs) > 0 and message.sources = run.evidence_refs));
  if v_item_count <> 6 or v_found_section_keys is distinct from v_section_keys then
    raise exception using errcode = '23514', message = 'All six selected Creative Directions require current human readiness.';
  end if;

  v_snapshot_payload := pg_catalog.jsonb_build_object(
    'contract_version', 'section-05-v3', 'campaign_id', p_campaign_pilot_id, 'creative_brief_id', p_creative_brief_id,
    'brain_build_id', v_brain_build_id, 'brain_vector_store_id', v_brain_vector_store_id,
    'brain_input_versions', v_brain_inputs, 'rule_version', v_rule_version,
    'rule_content_hash', v_rule_content_hash, 'items', v_items
  );
  v_snapshot_hash := pg_catalog.encode(extensions.digest(v_snapshot_payload::text, 'sha256'), 'hex');
  select snapshot.id, snapshot.version_number into v_snapshot_id, v_snapshot_version
  from public.campaign_creative_foundation_snapshots as snapshot
  where snapshot.creative_brief_id = p_creative_brief_id and snapshot.snapshot_hash = v_snapshot_hash and snapshot.status = 'READY' for update;
  if v_snapshot_id is not null then return query select v_snapshot_id, v_snapshot_version, v_snapshot_hash, true; return; end if;
  update public.campaign_creative_foundation_snapshots as snapshot
  set status = 'STALE', stale_at = now(), stale_reason = 'Superseded by a newer Creative Foundation Snapshot.'
  where snapshot.creative_brief_id = p_creative_brief_id and snapshot.status = 'READY';
  select coalesce(max(snapshot.version_number), 0) + 1 into v_snapshot_version
  from public.campaign_creative_foundation_snapshots as snapshot where snapshot.creative_brief_id = p_creative_brief_id;
  insert into public.campaign_creative_foundation_snapshots (
    campaign_pilot_id, creative_brief_id, brain_build_id, brain_vector_store_id, brain_input_versions,
    rule_version, rule_content_hash, version_number, snapshot_hash, status, created_by
  ) values (
    p_campaign_pilot_id, p_creative_brief_id, v_brain_build_id, v_brain_vector_store_id, v_brain_inputs,
    v_rule_version, v_rule_content_hash, v_snapshot_version, v_snapshot_hash, 'READY', p_created_by
  ) returning id into v_snapshot_id;
  insert into public.campaign_creative_foundation_snapshot_items (
    foundation_snapshot_id, section_key, direction_id, readiness_id, title_snapshot, content_snapshot, content_hash,
    origin, development_state, source_message_id, agent_run_id, evidence_refs, ready_by, ready_at,
    rule_version, rule_content_hash, prompt_id, prompt_version, model
  ) select v_snapshot_id, item ->> 'section_key', (item ->> 'direction_id')::uuid,
    (item ->> 'readiness_id')::uuid, item ->> 'title', item ->> 'content', item ->> 'content_hash',
    item ->> 'origin', item ->> 'development_state', nullif(item ->> 'source_message_id', '')::uuid,
    nullif(item ->> 'agent_run_id', '')::uuid, item -> 'evidence_refs', (item ->> 'ready_by')::uuid,
    (item ->> 'ready_at')::timestamptz, item ->> 'rule_version', item ->> 'rule_content_hash',
    item ->> 'prompt_id', item ->> 'prompt_version', item ->> 'model'
  from pg_catalog.jsonb_array_elements(v_items) as item;
  return query select v_snapshot_id, v_snapshot_version, v_snapshot_hash, false;
end;
$$;

-- Existing seven-item snapshots remain audit records but can no longer unlock
-- downstream Visual Development. The established staleness trigger propagates
-- this to Art Direction and its descendants without deleting assets.
update public.campaign_creative_foundation_snapshots as snapshot
set status = 'STALE',
    stale_at = now(),
    stale_reason = 'CREATIVE_PLATFORM was retired from the active Creative Foundation contract.'
where snapshot.status = 'READY'
  and exists (
    select 1 from public.campaign_creative_foundation_snapshot_items as item
    where item.foundation_snapshot_id = snapshot.id and item.section_key = 'CREATIVE_PLATFORM'
  );
