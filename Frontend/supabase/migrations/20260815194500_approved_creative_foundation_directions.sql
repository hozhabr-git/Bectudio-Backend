-- Collapse Creative Direction selection and development state into one
-- server-authoritative human approval decision per Foundation section.

alter table public.campaign_creative_directions
  add column approved_at timestamptz,
  add column approved_by uuid references public.users_profile(id);

alter table public.campaign_creative_directions
  add constraint campaign_creative_directions_approval_actor_check
  check ((approved_at is null) = (approved_by is null));

alter table public.campaign_creative_foundation_snapshot_items
  add column approved_at timestamptz,
  add column approved_by uuid references public.users_profile(id);

-- Only the old final state is an approval. A selected direction that had not
-- been refined remains a saved direction under the new contract.
update public.campaign_creative_directions as direction
set approved_at = coalesce(
      (
        select readiness.ready_at
        from public.campaign_creative_direction_readiness as readiness
        where readiness.direction_id = direction.id
        order by readiness.ready_at desc
        limit 1
      ),
      direction.updated_at
    ),
    approved_by = coalesce(
      (
        select readiness.ready_by
        from public.campaign_creative_direction_readiness as readiness
        where readiness.direction_id = direction.id
        order by readiness.ready_at desc
        limit 1
      ),
      direction.created_by
    )
where direction.is_selected = true
  and direction.development_state = 'REFINED'
  and coalesce(
    (
      select readiness.ready_by
      from public.campaign_creative_direction_readiness as readiness
      where readiness.direction_id = direction.id
      order by readiness.ready_at desc
      limit 1
    ),
    direction.created_by
  ) is not null;

update public.campaign_creative_foundation_snapshot_items as item
set approved_at = item.ready_at,
    approved_by = item.ready_by;

create unique index campaign_creative_directions_approved_section_key
  on public.campaign_creative_directions (creative_brief_id, section_key)
  where approved_at is not null;

create or replace function public.approve_campaign_creative_direction_atomic(
  p_creative_brief_id uuid,
  p_section_key text,
  p_direction_id uuid,
  p_approved_by uuid
)
returns uuid
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_direction public.campaign_creative_directions%rowtype;
  v_previous public.campaign_creative_directions%rowtype;
  v_now timestamptz := now();
begin
  if p_creative_brief_id is null or p_section_key is null
     or p_approved_by is null then
    raise exception using errcode = '22023', message = 'Creative Direction approval is incomplete.';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(p_creative_brief_id::text || ':' || p_section_key, 0)
  );

  perform 1
  from public.campaign_creative_brief_sections as section
  where section.creative_brief_id = p_creative_brief_id
    and section.section_key = p_section_key
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Creative Direction section not found.';
  end if;

  perform 1 from public.users_profile where id = p_approved_by;
  if not found then
    raise exception using errcode = 'P0002', message = 'Creative Direction approver was not found.';
  end if;

  select direction.* into v_previous
  from public.campaign_creative_directions as direction
  where direction.creative_brief_id = p_creative_brief_id
    and direction.section_key = p_section_key
    and direction.approved_at is not null
  for update;

  if p_direction_id is null then
    update public.campaign_creative_directions as direction
    set approved_at = null,
        approved_by = null,
        updated_at = v_now
    where direction.creative_brief_id = p_creative_brief_id
      and direction.section_key = p_section_key
      and direction.approved_at is not null;

    update public.campaign_creative_brief_sections as section
    set content = '',
        updated_at = v_now
    where section.creative_brief_id = p_creative_brief_id
      and section.section_key = p_section_key
      and (v_previous.id is null or section.content = v_previous.content);

    return null;
  end if;

  select direction.* into v_direction
  from public.campaign_creative_directions as direction
  where direction.id = p_direction_id
    and direction.creative_brief_id = p_creative_brief_id
    and direction.section_key = p_section_key
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Creative Direction not found.';
  end if;

  if v_direction.approved_at is not null then
    return v_direction.id;
  end if;

  update public.campaign_creative_directions as direction
  set approved_at = null,
      approved_by = null,
      updated_at = v_now
  where direction.creative_brief_id = p_creative_brief_id
    and direction.section_key = p_section_key
    and direction.approved_at is not null
    and direction.id <> v_direction.id;

  update public.campaign_creative_directions as direction
  set approved_at = v_now,
      approved_by = p_approved_by,
      updated_at = v_now
  where direction.id = v_direction.id;

  update public.campaign_creative_brief_sections as section
  set content = v_direction.content,
      updated_at = v_now
  where section.creative_brief_id = p_creative_brief_id
    and section.section_key = p_section_key
    and section.content is distinct from v_direction.content;

  return v_direction.id;
end;
$$;

create or replace function public.update_campaign_creative_direction_atomic(
  p_creative_brief_id uuid,
  p_section_key text,
  p_direction_id uuid,
  p_expected_updated_at timestamptz,
  p_title text,
  p_content text
)
returns uuid
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_direction public.campaign_creative_directions%rowtype;
  v_now timestamptz := now();
begin
  if p_creative_brief_id is null or p_section_key is null
     or p_direction_id is null or p_expected_updated_at is null
     or p_content is null or btrim(p_content) = '' then
    raise exception using errcode = '22023', message = 'Creative Direction update is incomplete.';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(p_creative_brief_id::text || ':' || p_section_key, 0)
  );

  select direction.* into v_direction
  from public.campaign_creative_directions as direction
  where direction.id = p_direction_id
    and direction.creative_brief_id = p_creative_brief_id
    and direction.section_key = p_section_key
    and direction.updated_at = p_expected_updated_at
  for update;
  if not found then
    raise exception using errcode = '40001', message = 'Creative Direction changed before this update was saved.';
  end if;

  update public.campaign_creative_directions as direction
  set title = nullif(btrim(p_title), ''),
      content = btrim(p_content),
      approved_at = null,
      approved_by = null,
      updated_at = v_now
  where direction.id = v_direction.id;

  if v_direction.approved_at is not null then
    update public.campaign_creative_brief_sections as section
    set content = '',
        updated_at = v_now
    where section.creative_brief_id = p_creative_brief_id
      and section.section_key = p_section_key
      and section.content = v_direction.content;
  end if;

  return v_direction.id;
end;
$$;

-- Developing a saved Copilot proposal opens it for work; approval remains a
-- separate human action.
create or replace function public.develop_campaign_creative_direction_atomic(
  p_creative_brief_id uuid,
  p_section_key text,
  p_assistant_message_id uuid,
  p_created_by uuid
)
returns uuid
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_message public.campaign_creative_messages%rowtype;
  v_direction_id uuid;
begin
  if p_creative_brief_id is null or p_section_key is null
     or p_assistant_message_id is null or p_created_by is null then
    raise exception using errcode = '22023', message = 'Copilot direction metadata is incomplete.';
  end if;

  select message.* into v_message
  from public.campaign_creative_messages as message
  join public.campaign_creative_threads as thread on thread.id = message.thread_id
  where message.id = p_assistant_message_id
    and message.role = 'ASSISTANT'
    and thread.creative_brief_id = p_creative_brief_id
    and thread.section_key = p_section_key
  for update of message;
  if not found then
    raise exception using errcode = 'P0002', message = 'Copilot direction source not found.';
  end if;

  perform 1 from public.users_profile where id = p_created_by;
  if not found then
    raise exception using errcode = 'P0002', message = 'Creative Direction author not found.';
  end if;

  insert into public.campaign_creative_directions (
    creative_brief_id,
    section_key,
    content,
    origin,
    source_message_id,
    created_by
  ) values (
    p_creative_brief_id,
    p_section_key,
    v_message.content,
    'COPILOT',
    v_message.id,
    p_created_by
  )
  on conflict (source_message_id) do update
  set updated_at = campaign_creative_directions.updated_at
  where campaign_creative_directions.creative_brief_id = excluded.creative_brief_id
    and campaign_creative_directions.section_key = excluded.section_key
    and campaign_creative_directions.origin = 'COPILOT'
  returning id into v_direction_id;

  if v_direction_id is null then
    raise exception using errcode = '23505', message = 'Copilot direction source is already in use.';
  end if;

  return v_direction_id;
end;
$$;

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
    and direction.section_key = p_section_key and direction.approved_at is not null for update;
  if not found then raise exception using errcode = '23514', message = 'Only an Approved Direction can enter the Creative Foundation.'; end if;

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
  set readiness_state = 'STALE', stale_at = v_now, stale_reason = 'Superseded by a new Approved Direction confirmation.'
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
    'origin', direction.origin, 'approved_at', direction.approved_at, 'approved_by', direction.approved_by,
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
    and direction.approved_at is not null and readiness.brain_build_id = v_brain_build_id
    and readiness.brain_vector_store_id = v_brain_vector_store_id and readiness.rule_version = v_rule_version
    and readiness.rule_content_hash = v_rule_content_hash
    and readiness.direction_content_hash = public.campaign_creative_direction_content_hash(direction.title, direction.content)
    and (direction.origin <> 'COPILOT' or (run.id is not null and run.agent_kind = 'BRAINSTORMER'
      and run.brain_build_id = v_brain_build_id and run.campaign_vector_store_id = v_brain_vector_store_id
      and run.rule_version = v_rule_version and run.rule_content_hash = v_rule_content_hash
      and run.status = 'COMPLETED' and run.evidence_status = 'SUFFICIENT'
      and pg_catalog.jsonb_array_length(run.evidence_refs) > 0 and message.sources = run.evidence_refs));
  if v_item_count <> 6 or v_found_section_keys is distinct from v_section_keys then
    raise exception using errcode = '23514', message = 'All six Creative Foundation sections require one Approved Direction.';
  end if;

  v_snapshot_payload := pg_catalog.jsonb_build_object(
    'contract_version', 'section-05-v4', 'campaign_id', p_campaign_pilot_id, 'creative_brief_id', p_creative_brief_id,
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
    origin, approved_at, approved_by, source_message_id, agent_run_id, evidence_refs, ready_by, ready_at,
    rule_version, rule_content_hash, prompt_id, prompt_version, model
  ) select v_snapshot_id, item ->> 'section_key', (item ->> 'direction_id')::uuid,
    (item ->> 'readiness_id')::uuid, item ->> 'title', item ->> 'content', item ->> 'content_hash',
    item ->> 'origin', (item ->> 'approved_at')::timestamptz, nullif(item ->> 'approved_by', '')::uuid,
    nullif(item ->> 'source_message_id', '')::uuid, nullif(item ->> 'agent_run_id', '')::uuid,
    item -> 'evidence_refs', (item ->> 'ready_by')::uuid, (item ->> 'ready_at')::timestamptz,
    item ->> 'rule_version', item ->> 'rule_content_hash', item ->> 'prompt_id', item ->> 'prompt_version', item ->> 'model'
  from pg_catalog.jsonb_array_elements(v_items) as item;
  return query select v_snapshot_id, v_snapshot_version, v_snapshot_hash, false;
end;
$$;

create or replace function public.finalize_campaign_creative_foundation_atomic(
  p_campaign_pilot_id uuid,
  p_creative_brief_id uuid,
  p_ready_by uuid
)
returns table (
  foundation_snapshot_id uuid,
  snapshot_version integer,
  snapshot_hash text,
  reused_existing_snapshot boolean
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_section_keys constant text[] := array[
    'BIG_IDEA','CAMPAIGN_THEME','BRAND_NARRATIVE','STORYTELLING',
    'MESSAGING_HIERARCHY','CREATIVE_TERRITORIES'
  ];
  v_found_section_keys text[];
  v_direction record;
  v_brain_build_id uuid;
  v_brain_vector_store_id text;
  v_rule_version text;
  v_rule_content_hash text;
begin
  if p_campaign_pilot_id is null or p_creative_brief_id is null or p_ready_by is null then
    raise exception using errcode = '23514', message = 'Campaign, Creative Foundation, and approver are required.';
  end if;

  perform 1 from public.campaign_creative_briefs as brief
  where brief.id = p_creative_brief_id and brief.campaign_pilot_id = p_campaign_pilot_id for update;
  if not found then raise exception using errcode = '23514', message = 'Creative Foundation does not belong to this Campaign.'; end if;

  select pg_catalog.array_agg(direction.section_key order by pg_catalog.array_position(v_section_keys, direction.section_key))
  into v_found_section_keys from public.campaign_creative_directions as direction
  where direction.creative_brief_id = p_creative_brief_id
    and direction.section_key = any(v_section_keys)
    and direction.approved_at is not null;
  if v_found_section_keys is distinct from v_section_keys then
    raise exception using errcode = '23514', message = 'All six Creative Foundation sections require one Approved Direction.';
  end if;

  select applicable.brain_build_id, applicable.vector_store_id into v_brain_build_id, v_brain_vector_store_id
  from public.get_current_applicable_campaign_brain_build(p_campaign_pilot_id) as applicable;
  if v_brain_build_id is null then raise exception using errcode = '23514', message = 'An applicable READY Campaign Brain is required.'; end if;
  select rule.version, rule.content_hash into v_rule_version, v_rule_content_hash
  from public.campaign_creative_foundation_rule_versions as rule where rule.is_current = true;
  if v_rule_version is null then raise exception using errcode = '23514', message = 'A current Creative Foundation rule version is required.'; end if;

  for v_direction in
    select direction.* from public.campaign_creative_directions as direction
    where direction.creative_brief_id = p_creative_brief_id
      and direction.section_key = any(v_section_keys)
      and direction.approved_at is not null
    order by pg_catalog.array_position(v_section_keys, direction.section_key)
    for update
  loop
    if v_direction.origin = 'COPILOT' and not exists (
      select 1 from public.campaign_creative_messages as message
      join public.campaign_creative_agent_runs as run on run.id = message.agent_run_id
      where message.id = v_direction.source_message_id and message.role = 'ASSISTANT'
        and run.agent_kind = 'BRAINSTORMER' and run.brain_build_id = v_brain_build_id
        and run.campaign_vector_store_id = v_brain_vector_store_id
        and run.rule_version = v_rule_version and run.rule_content_hash = v_rule_content_hash
        and run.status = 'COMPLETED' and run.evidence_status = 'SUFFICIENT'
        and pg_catalog.jsonb_array_length(run.evidence_refs) > 0 and message.sources = run.evidence_refs
    ) then
      raise exception using errcode = '23514',
        message = pg_catalog.format('Section %s was created from an older Campaign Brain. Re-develop and approve it before confirming the Foundation.', v_direction.section_key);
    end if;

    perform public.mark_campaign_creative_direction_ready_atomic(
      p_campaign_pilot_id, p_creative_brief_id, v_direction.section_key, v_direction.id, p_ready_by
    );
  end loop;

  return query
  select snapshot.foundation_snapshot_id, snapshot.snapshot_version,
         snapshot.snapshot_hash, snapshot.reused_existing_snapshot
  from public.create_campaign_creative_foundation_snapshot_atomic(
    p_campaign_pilot_id, p_creative_brief_id, p_ready_by
  ) as snapshot;
end;
$$;

drop trigger if exists campaign_creative_directions_invalidate_foundation
on public.campaign_creative_directions;

create or replace function public.invalidate_campaign_creative_foundation_direction_dependency()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_reason text := 'An Approved Direction dependency changed.';
begin
  if old.title is distinct from new.title
     or old.content is distinct from new.content
     or old.section_key is distinct from new.section_key
     or old.origin is distinct from new.origin
     or old.source_message_id is distinct from new.source_message_id
     or old.approved_at is distinct from new.approved_at
     or old.approved_by is distinct from new.approved_by then
    update public.campaign_creative_direction_readiness as readiness
    set readiness_state = 'STALE', stale_at = now(), stale_reason = v_reason
    where readiness.direction_id = old.id
      and readiness.readiness_state = 'READY_FOR_VISUAL_DEVELOPMENT';

    update public.campaign_creative_foundation_snapshots as snapshot
    set status = 'STALE', stale_at = now(), stale_reason = v_reason
    where snapshot.status = 'READY'
      and exists (
        select 1 from public.campaign_creative_foundation_snapshot_items as item
        where item.foundation_snapshot_id = snapshot.id and item.direction_id = old.id
      );
  end if;
  return new;
end;
$$;

create trigger campaign_creative_directions_invalidate_foundation
after update of title, content, section_key, origin, source_message_id, approved_at, approved_by
on public.campaign_creative_directions
for each row execute function public.invalidate_campaign_creative_foundation_direction_dependency();

revoke all on function public.approve_campaign_creative_direction_atomic(uuid, text, uuid, uuid)
from public, anon, authenticated, authenticator, service_role;
grant execute on function public.approve_campaign_creative_direction_atomic(uuid, text, uuid, uuid)
to service_role;

revoke all on function public.update_campaign_creative_direction_atomic(uuid, text, uuid, timestamptz, text, text)
from public, anon, authenticated, authenticator, service_role;
grant execute on function public.update_campaign_creative_direction_atomic(uuid, text, uuid, timestamptz, text, text)
to service_role;

revoke all on function public.develop_campaign_creative_direction_atomic(uuid, text, uuid, uuid)
from public, anon, authenticated, authenticator, service_role;
grant execute on function public.develop_campaign_creative_direction_atomic(uuid, text, uuid, uuid)
to service_role;

revoke all on function public.mark_campaign_creative_direction_ready_atomic(uuid, uuid, text, uuid, uuid)
from public, anon, authenticated, authenticator, service_role;
grant execute on function public.mark_campaign_creative_direction_ready_atomic(uuid, uuid, text, uuid, uuid)
to service_role;

revoke all on function public.create_campaign_creative_foundation_snapshot_atomic(uuid, uuid, uuid)
from public, anon, authenticated, authenticator, service_role;
grant execute on function public.create_campaign_creative_foundation_snapshot_atomic(uuid, uuid, uuid)
to service_role;

revoke all on function public.finalize_campaign_creative_foundation_atomic(uuid, uuid, uuid)
from public, anon, authenticated, authenticator, service_role;
grant execute on function public.finalize_campaign_creative_foundation_atomic(uuid, uuid, uuid)
to service_role;

drop function public.select_campaign_creative_direction_atomic(uuid, text, uuid);
drop index public.campaign_creative_directions_selected_section_key;

alter table public.campaign_creative_foundation_snapshot_items
  drop constraint campaign_creative_foundation_snapshot_items_development_check,
  drop column development_state;

alter table public.campaign_creative_directions
  drop constraint campaign_creative_directions_development_state_check,
  drop column development_state,
  drop column is_selected;

notify pgrst, 'reload schema';
