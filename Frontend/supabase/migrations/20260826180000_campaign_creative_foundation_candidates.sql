-- Creative Strategy publication is a candidate-first workflow. Published
-- snapshots remain immutable and current until an evaluated, human-confirmed
-- candidate has a READY approved-knowledge artifact and is activated atomically.

create table public.campaign_creative_foundation_candidates (
  id uuid primary key default gen_random_uuid(),
  campaign_pilot_id uuid not null references public.campaign_pilots(id) on delete cascade,
  creative_brief_id uuid not null references public.campaign_creative_briefs(id) on delete cascade,
  base_foundation_snapshot_id uuid references public.campaign_creative_foundation_snapshots(id) on delete restrict,
  base_foundation_snapshot_hash text,
  change_set_id uuid references public.campaign_creative_strategy_change_sets(id) on delete restrict,
  brain_build_id uuid not null references public.campaign_pilot_brain_builds(id) on delete restrict,
  campaign_vector_store_id text not null,
  brain_input_versions jsonb not null,
  rule_version text not null references public.campaign_creative_foundation_rule_versions(version),
  rule_content_hash text not null,
  candidate_hash text not null,
  knowledge_content_hash text not null,
  status text not null default 'PENDING_EVALUATION',
  created_by uuid not null references public.users_profile(id) on delete restrict,
  created_at timestamptz not null default now(),
  evaluated_at timestamptz,
  staled_at timestamptz,
  stale_reason text,
  constraint campaign_creative_foundation_candidates_base_check check (
    (base_foundation_snapshot_id is null and base_foundation_snapshot_hash is null and change_set_id is null)
    or
    (base_foundation_snapshot_id is not null and base_foundation_snapshot_hash ~ '^[0-9a-f]{64}$')
  ),
  constraint campaign_creative_foundation_candidates_store_not_blank
    check (btrim(campaign_vector_store_id) <> ''),
  constraint campaign_creative_foundation_candidates_brain_inputs_check
    check (jsonb_typeof(brain_input_versions) = 'array' and jsonb_array_length(brain_input_versions) = 5),
  constraint campaign_creative_foundation_candidates_rule_hash_check
    check (rule_content_hash ~ '^[0-9a-f]{64}$'),
  constraint campaign_creative_foundation_candidates_hash_check
    check (candidate_hash ~ '^[0-9a-f]{64}$'),
  constraint campaign_creative_foundation_candidates_knowledge_hash_check
    check (knowledge_content_hash ~ '^[0-9a-f]{64}$'),
  constraint campaign_creative_foundation_candidates_status_check
    check (status in ('PENDING_EVALUATION','EVALUATED','PUBLICATION_PENDING','PUBLISHED','STALE')),
  constraint campaign_creative_foundation_candidates_stale_check check (
    (status = 'STALE' and staled_at is not null and nullif(btrim(stale_reason), '') is not null)
    or
    (status <> 'STALE' and staled_at is null and stale_reason is null)
  )
);

create index campaign_creative_foundation_candidates_hash_idx
  on public.campaign_creative_foundation_candidates (creative_brief_id, candidate_hash);

create unique index campaign_creative_foundation_candidates_one_active_idx
  on public.campaign_creative_foundation_candidates (creative_brief_id)
  where status in ('PENDING_EVALUATION','EVALUATED','PUBLICATION_PENDING');

create index campaign_creative_foundation_candidates_campaign_created_idx
  on public.campaign_creative_foundation_candidates (campaign_pilot_id, created_at desc);

create table public.campaign_creative_foundation_candidate_items (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.campaign_creative_foundation_candidates(id) on delete cascade,
  section_key text not null check (section_key in (
    'BIG_IDEA','CAMPAIGN_THEME','BRAND_NARRATIVE','STORYTELLING',
    'MESSAGING_HIERARCHY','CREATIVE_TERRITORIES'
  )),
  direction_id uuid not null references public.campaign_creative_directions(id) on delete restrict,
  readiness_id uuid not null references public.campaign_creative_direction_readiness(id) on delete restrict,
  title_snapshot text,
  content_snapshot text not null,
  content_hash text not null,
  origin text not null,
  source_message_id uuid references public.campaign_creative_messages(id) on delete restrict,
  source_agent_run_id uuid references public.campaign_creative_agent_runs(id) on delete restrict,
  evidence_refs jsonb not null default '[]'::jsonb,
  approved_by uuid not null references public.users_profile(id) on delete restrict,
  approved_at timestamptz not null,
  ready_by uuid not null references public.users_profile(id) on delete restrict,
  ready_at timestamptz not null,
  rule_version text not null references public.campaign_creative_foundation_rule_versions(version),
  rule_content_hash text not null,
  prompt_id text,
  prompt_version text,
  model text,
  local_evaluation_id uuid references public.campaign_creative_evaluations(id) on delete set null,
  local_evaluation_status text check (local_evaluation_status is null or local_evaluation_status in (
    'ALIGNED','NEEDS_ATTENTION','INSUFFICIENT_EVIDENCE'
  )),
  created_at timestamptz not null default now(),
  constraint campaign_creative_foundation_candidate_items_title_check
    check (title_snapshot is null or btrim(title_snapshot) <> ''),
  constraint campaign_creative_foundation_candidate_items_content_check
    check (btrim(content_snapshot) <> ''),
  constraint campaign_creative_foundation_candidate_items_hash_check
    check (content_hash ~ '^[0-9a-f]{64}$'),
  constraint campaign_creative_foundation_candidate_items_rule_hash_check
    check (rule_content_hash ~ '^[0-9a-f]{64}$'),
  constraint campaign_creative_foundation_candidate_items_evidence_check
    check (jsonb_typeof(evidence_refs) = 'array'),
  unique (candidate_id, section_key)
);

create table public.campaign_creative_foundation_evaluation_summaries (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.campaign_creative_foundation_candidates(id) on delete restrict,
  candidate_hash text not null,
  agent_run_id uuid not null references public.campaign_creative_agent_runs(id) on delete restrict,
  verdict text not null check (verdict in ('APPROVED','NEEDS_ATTENTION','INSUFFICIENT_EVIDENCE','REJECTED')),
  overall_score numeric(5,2) check (overall_score is null or overall_score between 0 and 100),
  structured_result jsonb not null,
  evidence_refs jsonb not null default '[]'::jsonb,
  prompt_version text not null,
  prompt_hash text not null,
  rule_version text not null references public.campaign_creative_foundation_rule_versions(version),
  rule_content_hash text not null,
  model text not null,
  evaluated_by uuid not null references public.users_profile(id) on delete restrict,
  evaluated_at timestamptz not null default now(),
  constraint campaign_creative_foundation_evaluation_candidate_hash_check
    check (candidate_hash ~ '^[0-9a-f]{64}$'),
  constraint campaign_creative_foundation_evaluation_prompt_hash_check
    check (prompt_hash ~ '^[0-9a-f]{64}$'),
  constraint campaign_creative_foundation_evaluation_rule_hash_check
    check (rule_content_hash ~ '^[0-9a-f]{64}$'),
  constraint campaign_creative_foundation_evaluation_result_check
    check (jsonb_typeof(structured_result) = 'object'),
  constraint campaign_creative_foundation_evaluation_evidence_check
    check (jsonb_typeof(evidence_refs) = 'array'),
  unique (candidate_id, candidate_hash)
);

create table public.campaign_creative_foundation_publications (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.campaign_creative_foundation_candidates(id) on delete restrict,
  evaluation_summary_id uuid not null references public.campaign_creative_foundation_evaluation_summaries(id) on delete restrict,
  status text not null default 'AWAITING_CONFIRMATION' check (status in (
    'AWAITING_CONFIRMATION','PREPARING_KNOWLEDGE','READY_TO_ACTIVATE','ACTIVE',
    'FAILED_RETRYABLE','FAILED_TERMINAL','SUPERSEDED'
  )),
  requested_by uuid not null references public.users_profile(id) on delete restrict,
  confirmed_by uuid references public.users_profile(id) on delete restrict,
  risk_acceptance text,
  knowledge_ledger_id uuid references public.campaign_approved_knowledge_artifacts(id) on delete restrict,
  activated_snapshot_id uuid references public.campaign_creative_foundation_snapshots(id) on delete restrict,
  idempotency_key text not null,
  failure_code text,
  failure_details text,
  knowledge_cleanup_status text not null default 'NOT_REQUIRED',
  constraint campaign_creative_publication_cleanup_status_check check (
    knowledge_cleanup_status in ('NOT_REQUIRED','PENDING','COMPLETE','FAILED')
  ),
  knowledge_cleanup_attempted_at timestamptz,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  activated_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint campaign_creative_foundation_publications_idempotency_not_blank
    check (btrim(idempotency_key) <> ''),
  constraint campaign_creative_foundation_publications_confirmation_check check (
    (confirmed_at is null and confirmed_by is null)
    or (confirmed_at is not null and confirmed_by is not null)
  ),
  unique (candidate_id),
  unique (idempotency_key)
);

create index campaign_creative_foundation_publications_cleanup_idx
  on public.campaign_creative_foundation_publications (knowledge_cleanup_status, updated_at)
  where status = 'ACTIVE' and knowledge_cleanup_status in ('PENDING','FAILED');

alter table public.campaign_creative_foundation_snapshots
  add column source_candidate_id uuid references public.campaign_creative_foundation_candidates(id) on delete restrict,
  add column approved_knowledge_artifact_id uuid references public.campaign_approved_knowledge_artifacts(id) on delete restrict;

alter table public.campaign_creative_agent_runs
  add column target_foundation_candidate_id uuid references public.campaign_creative_foundation_candidates(id) on delete restrict,
  add column input_foundation_candidate_hash text,
  add column prompt_content_hash text;

alter table public.campaign_creative_agent_runs
  add constraint campaign_creative_agent_runs_prompt_content_hash_check
  check (prompt_content_hash is null or prompt_content_hash ~ '^[0-9a-f]{64}$');

alter table public.campaign_creative_agent_runs
  drop constraint campaign_creative_agent_runs_input_scope_consistent;
alter table public.campaign_creative_agent_runs
  add constraint campaign_creative_agent_runs_input_scope_consistent check (
    (target_direction_id is null and input_direction_content_hash is null
      and target_foundation_snapshot_id is null and input_foundation_snapshot_hash is null
      and target_foundation_candidate_id is null and input_foundation_candidate_hash is null)
    or
    (target_direction_id is not null and input_direction_content_hash ~ '^[0-9a-f]{64}$'
      and target_foundation_snapshot_id is null and input_foundation_snapshot_hash is null
      and target_foundation_candidate_id is null and input_foundation_candidate_hash is null)
    or
    (target_direction_id is null and input_direction_content_hash is null
      and target_foundation_snapshot_id is not null and input_foundation_snapshot_hash ~ '^[0-9a-f]{64}$'
      and target_foundation_candidate_id is null and input_foundation_candidate_hash is null)
    or
    (target_direction_id is null and input_direction_content_hash is null
      and target_foundation_snapshot_id is null and input_foundation_snapshot_hash is null
      and target_foundation_candidate_id is not null and input_foundation_candidate_hash ~ '^[0-9a-f]{64}$')
  );

alter table public.campaign_creative_foundation_candidates enable row level security;
alter table public.campaign_creative_foundation_candidates force row level security;
alter table public.campaign_creative_foundation_candidate_items enable row level security;
alter table public.campaign_creative_foundation_candidate_items force row level security;
alter table public.campaign_creative_foundation_evaluation_summaries enable row level security;
alter table public.campaign_creative_foundation_evaluation_summaries force row level security;
alter table public.campaign_creative_foundation_publications enable row level security;
alter table public.campaign_creative_foundation_publications force row level security;

revoke all on public.campaign_creative_foundation_candidates from public, anon, authenticated;
revoke all on public.campaign_creative_foundation_candidate_items from public, anon, authenticated;
revoke all on public.campaign_creative_foundation_evaluation_summaries from public, anon, authenticated;
revoke all on public.campaign_creative_foundation_publications from public, anon, authenticated;
grant select, insert, update on public.campaign_creative_foundation_candidates to service_role;
grant select, insert on public.campaign_creative_foundation_candidate_items to service_role;
grant select, insert on public.campaign_creative_foundation_evaluation_summaries to service_role;
grant select, insert, update on public.campaign_creative_foundation_publications to service_role;

create or replace function public.reject_campaign_creative_candidate_item_mutation()
returns trigger language plpgsql security invoker set search_path = pg_catalog, public as $$
begin
  raise exception using errcode = '23514', message = 'Creative Foundation Candidate items are immutable.';
end;
$$;

create trigger campaign_creative_foundation_candidate_items_immutable
before update or delete on public.campaign_creative_foundation_candidate_items
for each row execute function public.reject_campaign_creative_candidate_item_mutation();

create or replace function public.stale_campaign_creative_candidates_for_direction_change()
returns trigger language plpgsql security invoker set search_path = pg_catalog, public as $$
begin
  if old.title is distinct from new.title or old.content is distinct from new.content
     or old.section_key is distinct from new.section_key
     or old.origin is distinct from new.origin
     or old.source_message_id is distinct from new.source_message_id
     or old.approved_at is distinct from new.approved_at
     or old.approved_by is distinct from new.approved_by then
    update public.campaign_creative_foundation_candidates as candidate
    set status = 'STALE', staled_at = now(),
        stale_reason = 'A Candidate Creative Direction changed after materialization.'
    where candidate.status in ('PENDING_EVALUATION','EVALUATED','PUBLICATION_PENDING')
      and exists (
        select 1 from public.campaign_creative_foundation_candidate_items as item
        where item.candidate_id = candidate.id and item.direction_id = old.id
      );
    update public.campaign_creative_foundation_publications as publication
    set status = 'SUPERSEDED', updated_at = now(),
        failure_code = 'CANDIDATE_STALE',
        failure_details = 'A Candidate Creative Direction changed after materialization.'
    where publication.status <> 'ACTIVE'
      and exists (
        select 1 from public.campaign_creative_foundation_candidates as candidate
        where candidate.id = publication.candidate_id and candidate.status = 'STALE'
      );
  end if;
  return new;
end;
$$;

create trigger campaign_creative_directions_stale_candidates
after update of title, content, section_key, origin, source_message_id, approved_at, approved_by
on public.campaign_creative_directions
for each row execute function public.stale_campaign_creative_candidates_for_direction_change();

create or replace function public.materialize_campaign_creative_foundation_candidate_atomic(
  p_campaign_pilot_id uuid,
  p_creative_brief_id uuid,
  p_change_set_id uuid,
  p_created_by uuid
)
returns table (candidate_id uuid, candidate_hash text, knowledge_content_hash text, reused_existing_candidate boolean)
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_section_keys constant text[] := array[
    'BIG_IDEA','CAMPAIGN_THEME','BRAND_NARRATIVE','STORYTELLING',
    'MESSAGING_HIERARCHY','CREATIVE_TERRITORIES'
  ];
  v_brain_build_id uuid;
  v_vector_store_id text;
  v_brain_inputs jsonb;
  v_rule_version text;
  v_rule_hash text;
  v_base_id uuid;
  v_base_hash text;
  v_items jsonb;
  v_keys text[];
  v_candidate_hash text;
  v_knowledge_text text;
  v_knowledge_hash text;
  v_candidate_id uuid;
begin
  if p_campaign_pilot_id is null or p_creative_brief_id is null or p_created_by is null then
    raise exception using errcode = '22023', message = 'Creative Foundation Candidate metadata is incomplete.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_creative_brief_id::text, 0));
  perform 1 from public.campaign_creative_briefs as brief
    where brief.id = p_creative_brief_id and brief.campaign_pilot_id = p_campaign_pilot_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creative Foundation was not found.'; end if;
  perform 1 from public.users_profile where id = p_created_by;
  if not found then raise exception using errcode = 'P0002', message = 'Creative Foundation Candidate actor was not found.'; end if;

  select applicable.brain_build_id, applicable.vector_store_id
    into v_brain_build_id, v_vector_store_id
  from public.get_current_applicable_campaign_brain_build(p_campaign_pilot_id) as applicable;
  if v_brain_build_id is null then
    raise exception using errcode = '23514', message = 'An applicable READY Campaign Brain is required.';
  end if;
  select jsonb_agg(jsonb_build_object(
    'document_type', input.document_type, 'document_version_id', input.document_version_id,
    'file_id', input.file_id, 'openai_file_id', input.openai_file_id,
    'vector_store_file_id', input.vector_store_file_id
  ) order by array_position(array['CLIENT_BRIEF','RESEARCH_REPORT','STRATEGIC_DIAGNOSIS','CAMPAIGN_STRATEGY','MEDIA_PLAN']::text[], input.document_type))
  into v_brain_inputs from public.campaign_pilot_brain_build_inputs as input
  where input.brain_build_id = v_brain_build_id and input.ingestion_status = 'READY';
  if v_brain_inputs is null or jsonb_array_length(v_brain_inputs) <> 5 then
    raise exception using errcode = '23514', message = 'Campaign Brain input provenance is incomplete.';
  end if;
  select rule.version, rule.content_hash into v_rule_version, v_rule_hash
  from public.campaign_creative_foundation_rule_versions as rule where rule.is_current;
  if v_rule_version is null then
    raise exception using errcode = '23514', message = 'A current Creative Foundation rule version is required.';
  end if;

  if p_change_set_id is null then
    select jsonb_agg(jsonb_build_object(
      'section_key', direction.section_key, 'direction_id', direction.id,
      'readiness_id', readiness.id, 'title', direction.title, 'content', direction.content,
      'content_hash', readiness.direction_content_hash, 'origin', direction.origin,
      'source_message_id', direction.source_message_id, 'source_agent_run_id', source_message.agent_run_id,
      'evidence_refs', coalesce(source_message.sources, '[]'::jsonb),
      'approved_by', direction.approved_by, 'approved_at', direction.approved_at,
      'ready_by', readiness.ready_by, 'ready_at', readiness.ready_at,
      'rule_version', readiness.rule_version, 'rule_content_hash', readiness.rule_content_hash,
      'prompt_id', source_run.prompt_id, 'prompt_version', source_run.prompt_version, 'model', source_run.model,
      'local_evaluation_id', local_evaluation.id, 'local_evaluation_status', local_evaluation.status
    ) order by array_position(v_section_keys, direction.section_key)),
    array_agg(direction.section_key order by array_position(v_section_keys, direction.section_key))
    into v_items, v_keys
    from public.campaign_creative_directions as direction
    join public.campaign_creative_direction_readiness as readiness
      on readiness.creative_brief_id = direction.creative_brief_id
     and readiness.section_key = direction.section_key and readiness.direction_id = direction.id
     and readiness.readiness_state = 'READY_FOR_VISUAL_DEVELOPMENT'
    left join public.campaign_creative_messages as source_message on source_message.id = direction.source_message_id
    left join public.campaign_creative_agent_runs as source_run on source_run.id = source_message.agent_run_id
    left join lateral (
      select evaluation.id, evaluation.status from public.campaign_creative_evaluations as evaluation
      where evaluation.creative_direction_id = direction.id and evaluation.resolved_at is null
      order by evaluation.created_at desc, evaluation.id desc limit 1
    ) as local_evaluation on true
    where direction.creative_brief_id = p_creative_brief_id
      and direction.section_key = any(v_section_keys) and direction.approved_at is not null
      and readiness.brain_build_id = v_brain_build_id and readiness.brain_vector_store_id = v_vector_store_id
      and readiness.rule_version = v_rule_version and readiness.rule_content_hash = v_rule_hash
      and readiness.direction_content_hash = public.campaign_creative_direction_content_hash(direction.title, direction.content);
  else
    select change_set.base_snapshot_id, change_set.base_snapshot_hash
      into v_base_id, v_base_hash
    from public.campaign_creative_strategy_change_sets as change_set
    join public.campaign_creative_foundation_snapshots as base on base.id = change_set.base_snapshot_id
    where change_set.id = p_change_set_id and change_set.campaign_pilot_id = p_campaign_pilot_id
      and change_set.creative_brief_id = p_creative_brief_id and change_set.state = 'OPEN'
      and base.is_current and base.status = 'READY' and base.snapshot_hash = change_set.base_snapshot_hash
    for update of change_set, base;
    if v_base_id is null then raise exception using errcode = 'P0001', message = 'STRATEGY_UPDATE_CONFLICT'; end if;

    select jsonb_agg(jsonb_build_object(
      'section_key', base_item.section_key,
      'direction_id', coalesce(proposed.id, base_item.direction_id),
      'readiness_id', coalesce(proposed_readiness.id, base_item.readiness_id),
      'title', coalesce(proposed.title, base_item.title_snapshot),
      'content', coalesce(proposed.content, base_item.content_snapshot),
      'content_hash', coalesce(change_item.proposed_content_hash, base_item.content_hash),
      'origin', coalesce(proposed.origin, base_item.origin),
      'source_message_id', coalesce(proposed.source_message_id, base_item.source_message_id),
      'source_agent_run_id', coalesce(proposed_message.agent_run_id, base_item.agent_run_id),
      'evidence_refs', coalesce(proposed_message.sources, base_item.evidence_refs, '[]'::jsonb),
      'approved_by', coalesce(proposed.approved_by, base_item.approved_by),
      'approved_at', coalesce(proposed.approved_at, base_item.approved_at),
      'ready_by', coalesce(proposed_readiness.ready_by, base_item.ready_by),
      'ready_at', coalesce(proposed_readiness.ready_at, base_item.ready_at),
      'rule_version', coalesce(proposed_readiness.rule_version, base_item.rule_version),
      'rule_content_hash', coalesce(proposed_readiness.rule_content_hash, base_item.rule_content_hash),
      'prompt_id', coalesce(proposed_run.prompt_id, base_item.prompt_id),
      'prompt_version', coalesce(proposed_run.prompt_version, base_item.prompt_version),
      'model', coalesce(proposed_run.model, base_item.model),
      'local_evaluation_id', local_evaluation.id,
      'local_evaluation_status', local_evaluation.status
    ) order by array_position(v_section_keys, base_item.section_key)),
    array_agg(base_item.section_key order by array_position(v_section_keys, base_item.section_key))
    into v_items, v_keys
    from public.campaign_creative_foundation_snapshot_items as base_item
    left join public.campaign_creative_strategy_change_items as change_item
      on change_item.change_set_id = p_change_set_id and change_item.section_key = base_item.section_key
    left join public.campaign_creative_directions as proposed on proposed.id = change_item.proposed_direction_id
    left join public.campaign_creative_direction_readiness as proposed_readiness
      on proposed_readiness.direction_id = proposed.id and proposed_readiness.readiness_state = 'READY_FOR_VISUAL_DEVELOPMENT'
     and proposed_readiness.direction_content_hash = change_item.proposed_content_hash
     and proposed_readiness.brain_build_id = v_brain_build_id and proposed_readiness.brain_vector_store_id = v_vector_store_id
     and proposed_readiness.rule_version = v_rule_version and proposed_readiness.rule_content_hash = v_rule_hash
    left join public.campaign_creative_messages as proposed_message on proposed_message.id = proposed.source_message_id
    left join public.campaign_creative_agent_runs as proposed_run on proposed_run.id = proposed_message.agent_run_id
    left join lateral (
      select evaluation.id, evaluation.status from public.campaign_creative_evaluations as evaluation
      where evaluation.creative_direction_id = coalesce(proposed.id, base_item.direction_id)
        and evaluation.resolved_at is null
      order by evaluation.created_at desc, evaluation.id desc limit 1
    ) as local_evaluation on true
    where base_item.foundation_snapshot_id = v_base_id
      and (change_item.id is null or (proposed.id is not null and proposed.approved_at is not null and proposed_readiness.id is not null));
  end if;

  if v_items is null or jsonb_array_length(v_items) <> 6 or v_keys is distinct from v_section_keys then
    raise exception using errcode = '23514', message = 'All six Creative Foundation sections require one current Approved Direction.';
  end if;
  select string_agg(
    case item ->> 'section_key'
      when 'BIG_IDEA' then 'Big Idea'
      when 'CAMPAIGN_THEME' then 'Campaign Theme'
      when 'BRAND_NARRATIVE' then 'Brand Narrative'
      when 'STORYTELLING' then 'Storytelling'
      when 'MESSAGING_HIERARCHY' then 'Messaging Hierarchy'
      when 'CREATIVE_TERRITORIES' then 'Creative Territories'
    end || case when nullif(btrim(item ->> 'title'), '') is null then '' else ' — ' || btrim(item ->> 'title') end ||
    E':\n' || btrim(item ->> 'content'), E'\n\n'
    order by array_position(v_section_keys, item ->> 'section_key')
  ) into v_knowledge_text from jsonb_array_elements(v_items) as item;
  v_knowledge_hash := encode(extensions.digest(convert_to(v_knowledge_text, 'UTF8'), 'sha256'), 'hex');
  v_candidate_hash := encode(extensions.digest(jsonb_build_object(
    'contract_version', 'creative-foundation-candidate-v1',
    'campaign_id', p_campaign_pilot_id, 'creative_brief_id', p_creative_brief_id,
    'base_snapshot_id', v_base_id, 'base_snapshot_hash', v_base_hash,
    'change_set_id', p_change_set_id, 'brain_build_id', v_brain_build_id,
    'campaign_vector_store_id', v_vector_store_id, 'brain_input_versions', v_brain_inputs,
    'rule_version', v_rule_version, 'rule_content_hash', v_rule_hash, 'items', v_items
  )::text, 'sha256'), 'hex');

  select candidate.id into v_candidate_id
  from public.campaign_creative_foundation_candidates as candidate
  where candidate.creative_brief_id = p_creative_brief_id
    and candidate.candidate_hash = v_candidate_hash
    and candidate.status in ('PENDING_EVALUATION','EVALUATED','PUBLICATION_PENDING');
  if v_candidate_id is not null then
    return query select v_candidate_id, v_candidate_hash, v_knowledge_hash, true;
    return;
  end if;
  update public.campaign_creative_foundation_candidates
  set status = 'STALE', staled_at = now(), stale_reason = 'Superseded by a newer Creative Foundation Candidate.'
  where creative_brief_id = p_creative_brief_id
    and status in ('PENDING_EVALUATION','EVALUATED','PUBLICATION_PENDING');
  insert into public.campaign_creative_foundation_candidates (
    campaign_pilot_id, creative_brief_id, base_foundation_snapshot_id,
    base_foundation_snapshot_hash, change_set_id, brain_build_id,
    campaign_vector_store_id, brain_input_versions, rule_version,
    rule_content_hash, candidate_hash, knowledge_content_hash, created_by
  ) values (
    p_campaign_pilot_id, p_creative_brief_id, v_base_id, v_base_hash,
    p_change_set_id, v_brain_build_id, v_vector_store_id, v_brain_inputs,
    v_rule_version, v_rule_hash, v_candidate_hash, v_knowledge_hash, p_created_by
  ) returning id into v_candidate_id;
  insert into public.campaign_creative_foundation_candidate_items (
    candidate_id, section_key, direction_id, readiness_id, title_snapshot,
    content_snapshot, content_hash, origin, source_message_id, source_agent_run_id,
    evidence_refs, approved_by, approved_at, ready_by, ready_at, rule_version,
    rule_content_hash, prompt_id, prompt_version, model, local_evaluation_id,
    local_evaluation_status
  ) select v_candidate_id, item ->> 'section_key', (item ->> 'direction_id')::uuid,
    (item ->> 'readiness_id')::uuid, nullif(item ->> 'title', ''), item ->> 'content',
    item ->> 'content_hash', item ->> 'origin', nullif(item ->> 'source_message_id', '')::uuid,
    nullif(item ->> 'source_agent_run_id', '')::uuid, coalesce(item -> 'evidence_refs', '[]'::jsonb),
    (item ->> 'approved_by')::uuid, (item ->> 'approved_at')::timestamptz,
    (item ->> 'ready_by')::uuid, (item ->> 'ready_at')::timestamptz,
    item ->> 'rule_version', item ->> 'rule_content_hash', nullif(item ->> 'prompt_id', ''),
    nullif(item ->> 'prompt_version', ''), nullif(item ->> 'model', ''),
    nullif(item ->> 'local_evaluation_id', '')::uuid, nullif(item ->> 'local_evaluation_status', '')
  from jsonb_array_elements(v_items) as item;
  return query select v_candidate_id, v_candidate_hash, v_knowledge_hash, false;
end;
$$;

create or replace function public.record_campaign_creative_candidate_evaluation_atomic(
  p_candidate_id uuid,
  p_candidate_hash text,
  p_agent_run_id uuid,
  p_verdict text,
  p_overall_score numeric,
  p_structured_result jsonb,
  p_prompt_hash text,
  p_evaluated_by uuid
)
returns uuid language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_candidate public.campaign_creative_foundation_candidates%rowtype;
  v_run public.campaign_creative_agent_runs%rowtype;
  v_summary_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_candidate_id::text, 0));
  select * into v_candidate from public.campaign_creative_foundation_candidates
    where id = p_candidate_id and status = 'PENDING_EVALUATION' for update;
  if v_candidate.id is null or v_candidate.candidate_hash <> p_candidate_hash then
    raise exception using errcode = '23514', message = 'Creative Foundation Candidate changed before evaluation completed.';
  end if;
  select * into v_run from public.campaign_creative_agent_runs
    where id = p_agent_run_id and agent_kind = 'EVALUATOR' and section_key is null
      and target_foundation_candidate_id = v_candidate.id
      and input_foundation_candidate_hash = v_candidate.candidate_hash
      and brain_build_id = v_candidate.brain_build_id
      and campaign_vector_store_id = v_candidate.campaign_vector_store_id
      and rule_version = v_candidate.rule_version and rule_content_hash = v_candidate.rule_content_hash
      and previous_response_id is null and status = 'COMPLETED';
  if v_run.id is null or v_run.prompt_content_hash is null
     or v_run.prompt_content_hash <> p_prompt_hash then
    raise exception using errcode = '23514', message = 'Whole Strategy evaluation provenance is invalid.';
  end if;
  if p_verdict not in ('APPROVED','NEEDS_ATTENTION','INSUFFICIENT_EVIDENCE','REJECTED')
     or p_structured_result is null or jsonb_typeof(p_structured_result) <> 'object'
     or jsonb_typeof(p_structured_result -> 'evaluations') <> 'array'
     or jsonb_array_length(p_structured_result -> 'evaluations') <> 6
     or p_prompt_hash !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'Whole Strategy evaluation result is invalid.';
  end if;
  insert into public.campaign_creative_foundation_evaluation_summaries (
    candidate_id, candidate_hash, agent_run_id, verdict, overall_score,
    structured_result, evidence_refs, prompt_version, prompt_hash, rule_version,
    rule_content_hash, model, evaluated_by
  ) values (
    v_candidate.id, v_candidate.candidate_hash, v_run.id, p_verdict, p_overall_score,
    p_structured_result, v_run.evidence_refs, v_run.prompt_version, p_prompt_hash,
    v_run.rule_version, v_run.rule_content_hash, v_run.model, p_evaluated_by
  ) returning id into v_summary_id;
  update public.campaign_creative_foundation_candidates
  set status = 'EVALUATED', evaluated_at = now() where id = v_candidate.id;
  return v_summary_id;
end;
$$;

create or replace function public.confirm_campaign_creative_foundation_publication_atomic(
  p_candidate_id uuid,
  p_candidate_hash text,
  p_risk_acceptance text,
  p_idempotency_key text,
  p_confirmed_by uuid
)
returns uuid language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_candidate public.campaign_creative_foundation_candidates%rowtype;
  v_summary public.campaign_creative_foundation_evaluation_summaries%rowtype;
  v_publication_id uuid;
  v_current_brain_id uuid;
  v_current_store_id text;
  v_current_rule_version text;
  v_current_rule_hash text;
begin
  if nullif(btrim(p_idempotency_key), '') is null then
    raise exception using errcode = '22023', message = 'Publication idempotency key is required.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_candidate_id::text, 0));
  perform 1 from public.users_profile where id = p_confirmed_by and global_role = 'PLATFORM_OWNER';
  if not found then raise exception using errcode = '42501', message = 'Only a Platform Owner can publish Campaign Strategy.'; end if;
  select * into v_candidate from public.campaign_creative_foundation_candidates
    where id = p_candidate_id and status = 'EVALUATED' for update;
  if v_candidate.id is null or v_candidate.candidate_hash <> p_candidate_hash then
    raise exception using errcode = '23514', message = 'Creative Foundation Candidate is not publishable.';
  end if;
  select applicable.brain_build_id, applicable.vector_store_id
    into v_current_brain_id, v_current_store_id
  from public.get_current_applicable_campaign_brain_build(v_candidate.campaign_pilot_id) as applicable;
  select version, content_hash into v_current_rule_version, v_current_rule_hash
  from public.campaign_creative_foundation_rule_versions where is_current;
  if v_current_brain_id is distinct from v_candidate.brain_build_id
     or v_current_store_id is distinct from v_candidate.campaign_vector_store_id
     or v_current_rule_version is distinct from v_candidate.rule_version
     or v_current_rule_hash is distinct from v_candidate.rule_content_hash then
    raise exception using errcode = '23514', message = 'Strategy Candidate dependencies changed after evaluation.';
  end if;
  select * into v_summary from public.campaign_creative_foundation_evaluation_summaries
    where candidate_id = v_candidate.id and candidate_hash = v_candidate.candidate_hash;
  if v_summary.verdict in ('INSUFFICIENT_EVIDENCE','REJECTED') then
    raise exception using errcode = '23514', message = 'This Whole Strategy evaluation cannot be overridden.';
  end if;
  if v_summary.verdict = 'NEEDS_ATTENTION' and nullif(btrim(p_risk_acceptance), '') is null then
    raise exception using errcode = '23514', message = 'Explicit risk acceptance is required for NEEDS_ATTENTION.';
  end if;
  insert into public.campaign_creative_foundation_publications (
    candidate_id, evaluation_summary_id, status, requested_by, confirmed_by,
    risk_acceptance, idempotency_key, confirmed_at
  ) values (
    v_candidate.id, v_summary.id, 'PREPARING_KNOWLEDGE', p_confirmed_by,
    p_confirmed_by, nullif(btrim(p_risk_acceptance), ''), p_idempotency_key, now()
  ) on conflict (idempotency_key) do update set updated_at = now()
  returning id into v_publication_id;
  update public.campaign_creative_foundation_candidates
  set status = 'PUBLICATION_PENDING' where id = v_candidate.id;
  return v_publication_id;
end;
$$;

create or replace function public.activate_campaign_creative_foundation_publication_atomic(
  p_publication_id uuid,
  p_candidate_hash text,
  p_knowledge_ledger_id uuid,
  p_activated_by uuid
)
returns table (foundation_snapshot_id uuid, snapshot_version integer, snapshot_hash text)
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_publication public.campaign_creative_foundation_publications%rowtype;
  v_candidate public.campaign_creative_foundation_candidates%rowtype;
  v_ledger public.campaign_approved_knowledge_artifacts%rowtype;
  v_snapshot_id uuid;
  v_version integer;
begin
  perform 1 from public.users_profile where id = p_activated_by and global_role = 'PLATFORM_OWNER';
  if not found then raise exception using errcode = '42501', message = 'Only a Platform Owner can activate Campaign Strategy.'; end if;
  select * into v_publication from public.campaign_creative_foundation_publications
    where id = p_publication_id for update;
  if v_publication.id is null then raise exception using errcode = 'P0002', message = 'Strategy publication was not found.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_publication.candidate_id::text, 0));
  select * into v_candidate from public.campaign_creative_foundation_candidates
    where id = v_publication.candidate_id and status = 'PUBLICATION_PENDING' for update;
  if v_candidate.id is null or v_candidate.candidate_hash <> p_candidate_hash
     or v_publication.status not in ('PREPARING_KNOWLEDGE','READY_TO_ACTIVATE','FAILED_RETRYABLE') then
    raise exception using errcode = '23514', message = 'Strategy publication is stale or already completed.';
  end if;
  if v_candidate.base_foundation_snapshot_id is not null and not exists (
    select 1 from public.campaign_creative_foundation_snapshots as base
    where base.id = v_candidate.base_foundation_snapshot_id and base.is_current
      and base.status = 'READY' and base.snapshot_hash = v_candidate.base_foundation_snapshot_hash
  ) then raise exception using errcode = 'P0001', message = 'STRATEGY_UPDATE_CONFLICT'; end if;
  select * into v_ledger from public.campaign_approved_knowledge_artifacts
    where id = p_knowledge_ledger_id and campaign_pilot_id = v_candidate.campaign_pilot_id
      and brain_build_id = v_candidate.brain_build_id and stage_key = 'CREATIVE_STRATEGY'
      and artifact_key = 'creative-strategy' and content_hash = v_candidate.knowledge_content_hash
      and ingestion_status = 'READY' and ready_at is not null
      and nullif(btrim(openai_file_id), '') is not null
      and nullif(btrim(vector_store_file_id), '') is not null for update;
  if v_ledger.id is null then raise exception using errcode = '23514', message = 'Matching approved Strategy knowledge is not READY.'; end if;
  if exists (
    select 1 from public.campaign_creative_foundation_snapshots
    where creative_brief_id = v_candidate.creative_brief_id and snapshot_hash = v_candidate.candidate_hash
  ) then raise exception using errcode = '23505', message = 'This Strategy Candidate was already activated.'; end if;
  select coalesce(max(version_number), 0) + 1 into v_version
  from public.campaign_creative_foundation_snapshots where creative_brief_id = v_candidate.creative_brief_id;
  update public.campaign_creative_foundation_snapshots set is_current = false
  where creative_brief_id = v_candidate.creative_brief_id and is_current;
  insert into public.campaign_creative_foundation_snapshots (
    campaign_pilot_id, creative_brief_id, brain_build_id, brain_vector_store_id,
    brain_input_versions, rule_version, rule_content_hash, version_number,
    snapshot_hash, status, is_current, created_by, source_candidate_id,
    approved_knowledge_artifact_id
  ) values (
    v_candidate.campaign_pilot_id, v_candidate.creative_brief_id,
    v_candidate.brain_build_id, v_candidate.campaign_vector_store_id,
    v_candidate.brain_input_versions, v_candidate.rule_version,
    v_candidate.rule_content_hash, v_version, v_candidate.candidate_hash,
    'READY', true, p_activated_by, v_candidate.id, v_ledger.id
  ) returning id into v_snapshot_id;
  insert into public.campaign_creative_foundation_snapshot_items (
    foundation_snapshot_id, section_key, direction_id, readiness_id,
    title_snapshot, content_snapshot, content_hash, origin, source_message_id,
    agent_run_id, evidence_refs, ready_by, ready_at, rule_version,
    rule_content_hash, prompt_id, prompt_version, model, approved_at, approved_by
  ) select v_snapshot_id, item.section_key, item.direction_id, item.readiness_id,
    item.title_snapshot, item.content_snapshot, item.content_hash, item.origin,
    item.source_message_id, item.source_agent_run_id, item.evidence_refs,
    item.ready_by, item.ready_at, item.rule_version, item.rule_content_hash,
    item.prompt_id, item.prompt_version, item.model, item.approved_at, item.approved_by
  from public.campaign_creative_foundation_candidate_items as item
  where item.candidate_id = v_candidate.id;
  if (select count(*) from public.campaign_creative_foundation_snapshot_items where foundation_snapshot_id = v_snapshot_id) <> 6 then
    raise exception using errcode = '23514', message = 'Activated Strategy Snapshot is incomplete.';
  end if;
  update public.campaign_creative_foundation_candidates
    set status = 'PUBLISHED' where id = v_candidate.id;
  update public.campaign_creative_foundation_publications
    set status = 'ACTIVE', knowledge_ledger_id = v_ledger.id,
        activated_snapshot_id = v_snapshot_id, activated_at = now(), updated_at = now(),
        failure_code = null, failure_details = null,
        knowledge_cleanup_status = 'PENDING'
    where id = v_publication.id;
  if v_candidate.change_set_id is not null then
    update public.campaign_creative_strategy_change_sets
    set state = 'PUBLISHED', published_snapshot_id = v_snapshot_id,
        published_by = p_activated_by, published_at = now(), updated_at = now()
    where id = v_candidate.change_set_id and state = 'OPEN';
  end if;
  return query select v_snapshot_id, v_version, v_candidate.candidate_hash;
end;
$$;

-- New whole-Strategy evaluations target Candidates. Snapshot-scoped full
-- evaluations remain historical data but cannot be inserted after cutover.
create or replace function public.enforce_campaign_creative_agent_run_scope()
returns trigger language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  v_brain_build_id uuid;
  v_vector_store_id text;
  v_rule_version text;
  v_rule_content_hash text;
  v_direction public.campaign_creative_directions%rowtype;
  v_candidate public.campaign_creative_foundation_candidates%rowtype;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.campaign_pilot_id::text, 0));
  if not exists (select 1 from public.campaign_creative_briefs
    where id = new.creative_brief_id and campaign_pilot_id = new.campaign_pilot_id) then
    raise exception using errcode = '23514', message = 'Creative Agent run scope is invalid.';
  end if;
  select applicable.brain_build_id, applicable.vector_store_id into v_brain_build_id, v_vector_store_id
  from public.get_current_applicable_campaign_brain_build(new.campaign_pilot_id) as applicable;
  if v_brain_build_id is null or new.brain_build_id <> v_brain_build_id
     or new.campaign_vector_store_id <> v_vector_store_id then
    raise exception using errcode = '23514', message = 'Creative Agent run Campaign Brain is not applicable.';
  end if;
  select version, content_hash into v_rule_version, v_rule_content_hash
  from public.campaign_creative_foundation_rule_versions where is_current;
  if v_rule_version is null or new.rule_version <> v_rule_version
     or new.rule_content_hash <> v_rule_content_hash then
    raise exception using errcode = '23514', message = 'Creative Agent run rule provenance is not current.';
  end if;
  if new.agent_kind = 'BRAINSTORMER' then
    if new.section_key is null or new.target_foundation_candidate_id is not null
       or new.target_foundation_snapshot_id is not null then
      raise exception using errcode = '23514', message = 'Brainstormer requires one active Foundation section.';
    end if;
  elsif new.section_key is null then
    if new.target_foundation_candidate_id is null or new.target_direction_id is not null
       or new.target_foundation_snapshot_id is not null or new.previous_response_id is not null then
      raise exception using errcode = '23514', message = 'Whole Evaluator runs require one immutable Candidate and no response history.';
    end if;
  elsif new.target_direction_id is null or new.target_foundation_candidate_id is not null
     or new.target_foundation_snapshot_id is not null then
    raise exception using errcode = '23514', message = 'Section Evaluator runs require one persisted Creative Direction.';
  end if;
  if new.previous_response_id is not null and not exists (
    select 1 from public.campaign_creative_agent_runs as previous_run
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
  ) then raise exception using errcode = '23514', message = 'Creative Agent response chain is stale.'; end if;
  if new.target_direction_id is not null then
    select * into v_direction from public.campaign_creative_directions
    where id = new.target_direction_id and creative_brief_id = new.creative_brief_id
      and section_key = new.section_key for update;
    if v_direction.id is null or new.input_direction_content_hash is distinct from
      public.campaign_creative_direction_content_hash(v_direction.title, v_direction.content) then
      raise exception using errcode = '23514', message = 'Creative Agent run Direction input changed.';
    end if;
  end if;
  if new.target_foundation_candidate_id is not null then
    select * into v_candidate from public.campaign_creative_foundation_candidates
    where id = new.target_foundation_candidate_id and campaign_pilot_id = new.campaign_pilot_id
      and creative_brief_id = new.creative_brief_id and status = 'PENDING_EVALUATION' for update;
    if v_candidate.id is null or new.input_foundation_candidate_hash is distinct from v_candidate.candidate_hash
       or new.brain_build_id <> v_candidate.brain_build_id
       or new.campaign_vector_store_id <> v_candidate.campaign_vector_store_id
       or new.rule_version <> v_candidate.rule_version
       or new.rule_content_hash <> v_candidate.rule_content_hash then
      raise exception using errcode = '23514', message = 'Creative Agent Candidate input changed.';
    end if;
  end if;
  if exists (
    select 1 from jsonb_array_elements(new.evidence_refs) as evidence(value)
    where jsonb_typeof(evidence.value) <> 'object' or nullif(evidence.value ->> 'fileId', '') is null
      or not exists (select 1 from public.campaign_pilot_brain_build_inputs as input
        where input.brain_build_id = new.brain_build_id and input.ingestion_status = 'READY'
          and input.openai_file_id = evidence.value ->> 'fileId')
  ) then raise exception using errcode = '23514', message = 'Creative Agent evidence is outside the Campaign Brain snapshot.'; end if;
  return new;
end;
$$;

-- Fail closed: the service role can no longer invoke direct publication RPCs.
revoke execute on function public.create_campaign_creative_foundation_snapshot_atomic(uuid, uuid, uuid) from service_role;
revoke execute on function public.finalize_campaign_creative_foundation_atomic(uuid, uuid, uuid) from service_role;
revoke execute on function public.publish_campaign_creative_strategy_change_set_atomic(uuid, text, uuid) from service_role;

-- Whole-Strategy evaluation has a distinct Admin-managed prompt. Expanding the
-- existing registry keeps local and holistic evaluator instructions separately
-- versioned and auditable.
alter table public.campaign_studio_agent_prompt_versions
  drop constraint campaign_studio_agent_prompt_versions_agent_key_check;
alter table public.campaign_studio_agent_prompt_versions
  add constraint campaign_studio_agent_prompt_versions_agent_key_check
  check (agent_key in (
    'CREATIVE_STRATEGY_BRAINSTORM','CREATIVE_STRATEGY_EVALUATOR',
    'CREATIVE_STRATEGY_WHOLE_EVALUATOR',
    'VISUAL_DEVELOPMENT_BRAINSTORM','VISUAL_DEVELOPMENT_KEY_VISUAL_GENERATOR',
    'VISUAL_DEVELOPMENT_MOODBOARD_GENERATOR','VISUAL_DEVELOPMENT_EVALUATOR',
    'CREATIVE_DEVELOPMENT_BRAINSTORM','CREATIVE_DEVELOPMENT_ASSET_IMAGE_GENERATOR',
    'CREATIVE_DEVELOPMENT_SLIDE_IMAGE_GENERATOR','CREATIVE_DEVELOPMENT_EVALUATOR'
  ));

create or replace function public.publish_campaign_studio_agent_prompt_atomic(
  p_agent_key text, p_system_prompt text, p_content_hash text, p_created_by uuid
) returns integer language plpgsql security definer set search_path = pg_catalog, public as $$
declare v_version integer;
begin
  if p_agent_key not in (
    'CREATIVE_STRATEGY_BRAINSTORM','CREATIVE_STRATEGY_EVALUATOR',
    'CREATIVE_STRATEGY_WHOLE_EVALUATOR',
    'VISUAL_DEVELOPMENT_BRAINSTORM','VISUAL_DEVELOPMENT_KEY_VISUAL_GENERATOR',
    'VISUAL_DEVELOPMENT_MOODBOARD_GENERATOR','VISUAL_DEVELOPMENT_EVALUATOR',
    'CREATIVE_DEVELOPMENT_BRAINSTORM','CREATIVE_DEVELOPMENT_ASSET_IMAGE_GENERATOR',
    'CREATIVE_DEVELOPMENT_SLIDE_IMAGE_GENERATOR','CREATIVE_DEVELOPMENT_EVALUATOR'
  ) then raise exception 'Unknown Campaign Studio agent.'; end if;
  if char_length(btrim(p_system_prompt)) not between 40 and 20000
     or p_content_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid Campaign Studio prompt.';
  end if;
  if not exists (select 1 from public.users_profile
    where id = p_created_by and global_role = 'PLATFORM_OWNER') then
    raise exception 'Platform Owner is required.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('campaign-studio-agent-prompt:' || p_agent_key, 0));
  select coalesce(max(version), 0) + 1 into v_version
  from public.campaign_studio_agent_prompt_versions where agent_key = p_agent_key;
  update public.campaign_studio_agent_prompt_versions set is_active = false
  where agent_key = p_agent_key and is_active;
  insert into public.campaign_studio_agent_prompt_versions(
    agent_key, version, system_prompt, content_hash, is_active, created_by
  ) values (p_agent_key, v_version, btrim(p_system_prompt), p_content_hash, true, p_created_by);
  return v_version;
end;
$$;

revoke all on function public.materialize_campaign_creative_foundation_candidate_atomic(uuid,uuid,uuid,uuid) from public, anon, authenticated, authenticator;
revoke all on function public.record_campaign_creative_candidate_evaluation_atomic(uuid,text,uuid,text,numeric,jsonb,text,uuid) from public, anon, authenticated, authenticator;
revoke all on function public.confirm_campaign_creative_foundation_publication_atomic(uuid,text,text,text,uuid) from public, anon, authenticated, authenticator;
revoke all on function public.activate_campaign_creative_foundation_publication_atomic(uuid,text,uuid,uuid) from public, anon, authenticated, authenticator;
grant execute on function public.materialize_campaign_creative_foundation_candidate_atomic(uuid,uuid,uuid,uuid) to service_role;
grant execute on function public.record_campaign_creative_candidate_evaluation_atomic(uuid,text,uuid,text,numeric,jsonb,text,uuid) to service_role;
grant execute on function public.confirm_campaign_creative_foundation_publication_atomic(uuid,text,text,text,uuid) to service_role;
grant execute on function public.activate_campaign_creative_foundation_publication_atomic(uuid,text,uuid,uuid) to service_role;
revoke all on function public.publish_campaign_studio_agent_prompt_atomic(text,text,text,uuid) from public, anon, authenticated;
grant execute on function public.publish_campaign_studio_agent_prompt_atomic(text,text,text,uuid) to service_role;

revoke all on function public.reject_campaign_creative_candidate_item_mutation() from public, anon, authenticated, authenticator, service_role;
revoke all on function public.stale_campaign_creative_candidates_for_direction_change() from public, anon, authenticated, authenticator, service_role;
revoke all on function public.enforce_campaign_creative_agent_run_scope() from public, anon, authenticated, authenticator, service_role;

notify pgrst, 'reload schema';
