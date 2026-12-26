-- Section 5 -> Section 5.5 backend boundary.
--
-- This migration preserves legacy Creative Brief rows while introducing the
-- seven-section Creative Foundation contract, an applicable Campaign Brain
-- resolver, explicit human readiness, and immutable/versioned snapshots.

create table public.campaign_creative_foundation_rule_versions (
  version text primary key,
  contract_reference text not null,
  content text not null,
  content_hash text not null,
  is_current boolean not null default false,
  created_at timestamptz not null default now(),
  constraint campaign_creative_foundation_rule_version_not_blank
    check (btrim(version) <> ''),
  constraint campaign_creative_foundation_rule_reference_not_blank
    check (btrim(contract_reference) <> ''),
  constraint campaign_creative_foundation_rule_content_not_blank
    check (btrim(content) <> ''),
  constraint campaign_creative_foundation_rule_hash_check
    check (
      content_hash ~ '^[0-9a-f]{64}$'
      and content_hash = pg_catalog.encode(
        extensions.digest(pg_catalog.convert_to(content, 'UTF8'), 'sha256'),
        'hex'
      )
    )
);

create unique index campaign_creative_foundation_rule_one_current_idx
  on public.campaign_creative_foundation_rule_versions (is_current)
  where is_current = true;

with rule_context (content) as (
  values ($creative_foundation_rule$
Creative Foundation Rule Context v2

Evaluator rubric:
- strategic_traceability: Ground the artifact in Strategy and Media evidence.
- conceptual_distinction: Keep each of the seven artifacts distinct and non-duplicative.
- single_minded_coherence: Connect every artifact to one Big Idea and Desired Response.
- creative_platform_integrity: Keep the Platform distinct from Theme and Territories.
- brand_fit: Do not contradict Brand Role, Value Proposition, Key Message, or RTB.
- audience_fit: Do not invent or over-generalize audience or Persona facts.
- message_discipline: Preserve a clear hierarchy and require RTB for claims.
- media_execution_fit: Do not conflict with approved Media Strategy.
- evidence_sufficiency: Require real Campaign Brain evidence for material claims.

Do:
- Connect every artifact to specific Strategy or Media evidence.
- Preserve one Big Idea across all seven artifacts.
- Keep Creative Platform as the bridge between Big Idea and executional development.
- Distinguish Theme, Narrative, Storytelling, and Territories by role.
- Check Messaging Hierarchy against RTB and Desired Response.
- Keep Territories distinct and aligned with the Big Idea.
- Report insufficient evidence explicitly.
- Admit only selected and human-confirmed Directions to a Foundation Snapshot.

Don't:
- Invent opportunity, positioning, persona, claim, KPI, budget, or Campaign facts.
- Present a slogan as the Big Idea or a Theme as a Creative Territory.
- Merge Creative Platform with Campaign Theme or Creative Territories.
- Create competing primary messages.
- Override approved tone or constraints.
- Mark an evidence gap ALIGNED.
- Treat chat history as downstream Knowledge.
- Treat REFINED as READY_FOR_VISUAL_DEVELOPMENT.
- Make AI the owner or approver of a Direction.

Agent boundaries:
- BRAINSTORMER works on exactly one active Foundation section, returns grounded suggestions and evidence, and never selects or readies a Direction.
- EVALUATOR evaluates exactly one Direction or one immutable Foundation Snapshot, never rewrites it, and never changes selection or readiness.
- ALIGNED requires evidence from the same run; unknown or absent evidence is INSUFFICIENT_EVIDENCE.
$creative_foundation_rule$)
)
insert into public.campaign_creative_foundation_rule_versions (
  version,
  contract_reference,
  content,
  content_hash,
  is_current
)
select
  'creative-foundation-v2',
  'VIBE_SECTION_05_CREATIVE_FOUNDATION_AGENTS_v2.md',
  rule_context.content,
  pg_catalog.encode(
    extensions.digest(
      pg_catalog.convert_to(rule_context.content, 'UTF8'),
      'sha256'
    ),
    'hex'
  ),
  true
from rule_context;

create table public.campaign_creative_agent_runs (
  id uuid primary key default gen_random_uuid(),
  campaign_pilot_id uuid not null
    references public.campaign_pilots(id) on delete cascade,
  creative_brief_id uuid not null
    references public.campaign_creative_briefs(id) on delete cascade,
  brain_build_id uuid not null
    references public.campaign_pilot_brain_builds(id),
  agent_kind text not null,
  section_key text,
  target_direction_id uuid
    references public.campaign_creative_directions(id),
  input_direction_content_hash text,
  target_foundation_snapshot_id uuid,
  input_foundation_snapshot_hash text,
  previous_response_id text,
  evidence_status text,
  evidence_refs jsonb not null default '[]'::jsonb,
  provider text not null,
  model text not null,
  prompt_id text,
  prompt_version text not null,
  rule_version text not null
    references public.campaign_creative_foundation_rule_versions(version),
  rule_content_hash text not null,
  campaign_vector_store_id text not null,
  rule_vector_store_id text,
  openai_response_id text not null,
  status text not null default 'COMPLETED',
  requested_by uuid not null references public.users_profile(id),
  created_at timestamptz not null default now(),
  completed_at timestamptz not null default now(),
  constraint campaign_creative_agent_runs_kind_check
    check (agent_kind in ('BRAINSTORMER','EVALUATOR')),
  constraint campaign_creative_agent_runs_section_check
    check (section_key is null or section_key in (
      'BIG_IDEA','CREATIVE_PLATFORM','CAMPAIGN_THEME','BRAND_NARRATIVE',
      'STORYTELLING','MESSAGING_HIERARCHY','CREATIVE_TERRITORIES'
    )),
  constraint campaign_creative_agent_runs_provider_not_blank
    check (btrim(provider) <> ''),
  constraint campaign_creative_agent_runs_model_not_blank
    check (btrim(model) <> ''),
  constraint campaign_creative_agent_runs_prompt_id_not_blank
    check (prompt_id is null or btrim(prompt_id) <> ''),
  constraint campaign_creative_agent_runs_prompt_version_not_blank
    check (btrim(prompt_version) <> ''),
  constraint campaign_creative_agent_runs_campaign_store_not_blank
    check (btrim(campaign_vector_store_id) <> ''),
  constraint campaign_creative_agent_runs_rule_hash_check
    check (rule_content_hash ~ '^[0-9a-f]{64}$'),
  constraint campaign_creative_agent_runs_rule_store_not_blank
    check (rule_vector_store_id is null or btrim(rule_vector_store_id) <> ''),
  constraint campaign_creative_agent_runs_response_not_blank
    check (btrim(openai_response_id) <> ''),
  constraint campaign_creative_agent_runs_previous_response_not_blank
    check (previous_response_id is null or btrim(previous_response_id) <> ''),
  constraint campaign_creative_agent_runs_input_scope_consistent check (
    (target_direction_id is null
      and input_direction_content_hash is null
      and target_foundation_snapshot_id is null
      and input_foundation_snapshot_hash is null)
    or
    (target_direction_id is not null
      and input_direction_content_hash is not null
      and input_direction_content_hash ~ '^[0-9a-f]{64}$'
      and target_foundation_snapshot_id is null
      and input_foundation_snapshot_hash is null)
    or
    (target_direction_id is null
      and input_direction_content_hash is null
      and target_foundation_snapshot_id is not null
      and input_foundation_snapshot_hash is not null
      and input_foundation_snapshot_hash ~ '^[0-9a-f]{64}$')
  ),
  constraint campaign_creative_agent_runs_evidence_array
    check (jsonb_typeof(evidence_refs) = 'array'),
  constraint campaign_creative_agent_runs_evidence_status_check check (
    (agent_kind = 'BRAINSTORMER'
      and evidence_status is not null
      and evidence_status in ('SUFFICIENT','INSUFFICIENT'))
    or
    (agent_kind = 'EVALUATOR' and evidence_status is null)
  ),
  constraint campaign_creative_agent_runs_sufficient_evidence_check check (
    evidence_status <> 'SUFFICIENT' or jsonb_array_length(evidence_refs) > 0
  ),
  constraint campaign_creative_agent_runs_status_check
    check (status in ('COMPLETED')),
  constraint campaign_creative_agent_runs_response_key
    unique (openai_response_id)
);

create index campaign_creative_agent_runs_brief_created_idx
  on public.campaign_creative_agent_runs
  (creative_brief_id, section_key, created_at desc);

alter table public.campaign_creative_messages
  add column agent_run_id uuid
  references public.campaign_creative_agent_runs(id) on delete set null;

alter table public.campaign_creative_evaluations
  add column agent_run_id uuid
  references public.campaign_creative_agent_runs(id) on delete set null;

create index campaign_creative_messages_agent_run_idx
  on public.campaign_creative_messages (agent_run_id)
  where agent_run_id is not null;

create index campaign_creative_evaluations_agent_run_idx
  on public.campaign_creative_evaluations (agent_run_id)
  where agent_run_id is not null;

create table public.campaign_creative_direction_readiness (
  id uuid primary key default gen_random_uuid(),
  creative_brief_id uuid not null
    references public.campaign_creative_briefs(id) on delete cascade,
  section_key text not null,
  direction_id uuid not null
    references public.campaign_creative_directions(id),
  brain_build_id uuid not null
    references public.campaign_pilot_brain_builds(id),
  brain_vector_store_id text not null,
  rule_version text not null
    references public.campaign_creative_foundation_rule_versions(version),
  rule_content_hash text not null,
  direction_content_hash text not null,
  readiness_state text not null default 'READY_FOR_VISUAL_DEVELOPMENT',
  ready_by uuid not null references public.users_profile(id),
  ready_at timestamptz not null default now(),
  stale_at timestamptz,
  stale_reason text,
  constraint campaign_creative_direction_readiness_section_check
    check (section_key in (
      'BIG_IDEA','CREATIVE_PLATFORM','CAMPAIGN_THEME','BRAND_NARRATIVE',
      'STORYTELLING','MESSAGING_HIERARCHY','CREATIVE_TERRITORIES'
    )),
  constraint campaign_creative_direction_readiness_brain_store_not_blank
    check (btrim(brain_vector_store_id) <> ''),
  constraint campaign_creative_direction_readiness_rule_hash_check
    check (rule_content_hash ~ '^[0-9a-f]{64}$'),
  constraint campaign_creative_direction_readiness_content_hash_check
    check (direction_content_hash ~ '^[0-9a-f]{64}$'),
  constraint campaign_creative_direction_readiness_state_check
    check (readiness_state in ('READY_FOR_VISUAL_DEVELOPMENT','STALE')),
  constraint campaign_creative_direction_readiness_stale_consistent check (
    (readiness_state = 'READY_FOR_VISUAL_DEVELOPMENT'
      and stale_at is null and stale_reason is null)
    or
    (readiness_state = 'STALE'
      and stale_at is not null and nullif(btrim(stale_reason), '') is not null)
  )
);

create unique index campaign_creative_direction_readiness_active_section_idx
  on public.campaign_creative_direction_readiness
  (creative_brief_id, section_key)
  where readiness_state = 'READY_FOR_VISUAL_DEVELOPMENT';

create index campaign_creative_direction_readiness_direction_idx
  on public.campaign_creative_direction_readiness (direction_id, ready_at desc);

create table public.campaign_creative_foundation_snapshots (
  id uuid primary key default gen_random_uuid(),
  campaign_pilot_id uuid not null
    references public.campaign_pilots(id) on delete cascade,
  creative_brief_id uuid not null
    references public.campaign_creative_briefs(id) on delete cascade,
  brain_build_id uuid not null
    references public.campaign_pilot_brain_builds(id),
  brain_vector_store_id text not null,
  brain_input_versions jsonb not null,
  rule_version text not null
    references public.campaign_creative_foundation_rule_versions(version),
  rule_content_hash text not null,
  version_number integer not null,
  snapshot_hash text not null,
  status text not null default 'READY',
  created_by uuid not null references public.users_profile(id),
  created_at timestamptz not null default now(),
  stale_at timestamptz,
  stale_reason text,
  constraint campaign_creative_foundation_snapshots_brain_store_not_blank
    check (btrim(brain_vector_store_id) <> ''),
  constraint campaign_creative_foundation_snapshots_brain_inputs_array
    check (
      jsonb_typeof(brain_input_versions) = 'array'
      and jsonb_array_length(brain_input_versions) = 5
    ),
  constraint campaign_creative_foundation_snapshots_rule_hash_check
    check (rule_content_hash ~ '^[0-9a-f]{64}$'),
  constraint campaign_creative_foundation_snapshots_version_check
    check (version_number > 0),
  constraint campaign_creative_foundation_snapshots_hash_check
    check (snapshot_hash ~ '^[0-9a-f]{64}$'),
  constraint campaign_creative_foundation_snapshots_status_check
    check (status in ('READY','STALE')),
  constraint campaign_creative_foundation_snapshots_stale_consistent check (
    (status = 'READY' and stale_at is null and stale_reason is null)
    or
    (status = 'STALE'
      and stale_at is not null and nullif(btrim(stale_reason), '') is not null)
  ),
  constraint campaign_creative_foundation_snapshots_version_key
    unique (creative_brief_id, version_number),
  constraint campaign_creative_foundation_snapshots_hash_key
    unique (creative_brief_id, snapshot_hash)
);

create index campaign_creative_foundation_snapshots_campaign_status_idx
  on public.campaign_creative_foundation_snapshots
  (campaign_pilot_id, status, version_number desc);

create unique index campaign_creative_foundation_snapshots_one_ready_idx
  on public.campaign_creative_foundation_snapshots (creative_brief_id)
  where status = 'READY';

alter table public.campaign_creative_agent_runs
  add constraint campaign_creative_agent_runs_foundation_snapshot_fkey
  foreign key (target_foundation_snapshot_id)
  references public.campaign_creative_foundation_snapshots(id);

create table public.campaign_creative_foundation_snapshot_items (
  id uuid primary key default gen_random_uuid(),
  foundation_snapshot_id uuid not null
    references public.campaign_creative_foundation_snapshots(id) on delete cascade,
  section_key text not null,
  direction_id uuid not null
    references public.campaign_creative_directions(id),
  readiness_id uuid not null
    references public.campaign_creative_direction_readiness(id),
  title_snapshot text,
  content_snapshot text not null,
  content_hash text not null,
  origin text not null,
  development_state text not null,
  source_message_id uuid
    references public.campaign_creative_messages(id),
  agent_run_id uuid
    references public.campaign_creative_agent_runs(id),
  evidence_refs jsonb not null default '[]'::jsonb,
  ready_by uuid not null references public.users_profile(id),
  ready_at timestamptz not null,
  rule_version text not null
    references public.campaign_creative_foundation_rule_versions(version),
  rule_content_hash text not null,
  prompt_id text,
  prompt_version text,
  model text,
  created_at timestamptz not null default now(),
  constraint campaign_creative_foundation_snapshot_items_section_check
    check (section_key in (
      'BIG_IDEA','CREATIVE_PLATFORM','CAMPAIGN_THEME','BRAND_NARRATIVE',
      'STORYTELLING','MESSAGING_HIERARCHY','CREATIVE_TERRITORIES'
    )),
  constraint campaign_creative_foundation_snapshot_items_title_not_blank
    check (title_snapshot is null or btrim(title_snapshot) <> ''),
  constraint campaign_creative_foundation_snapshot_items_content_not_blank
    check (btrim(content_snapshot) <> ''),
  constraint campaign_creative_foundation_snapshot_items_hash_check
    check (content_hash ~ '^[0-9a-f]{64}$'),
  constraint campaign_creative_foundation_snapshot_items_rule_hash_check
    check (rule_content_hash ~ '^[0-9a-f]{64}$'),
  constraint campaign_creative_foundation_snapshot_items_origin_check
    check (origin in ('USER','COPILOT','LEGACY')),
  constraint campaign_creative_foundation_snapshot_items_development_check
    check (development_state in ('EXPLORED','REFINED')),
  constraint campaign_creative_foundation_snapshot_items_evidence_array
    check (jsonb_typeof(evidence_refs) = 'array'),
  constraint campaign_creative_foundation_snapshot_items_provenance_check
    check (
      (agent_run_id is null
        and prompt_id is null and prompt_version is null and model is null)
      or
      (agent_run_id is not null
        and prompt_version is not null and btrim(prompt_version) <> ''
        and model is not null and btrim(model) <> '')
    ),
  constraint campaign_creative_foundation_snapshot_items_section_key
    unique (foundation_snapshot_id, section_key),
  constraint campaign_creative_foundation_snapshot_items_direction_key
    unique (foundation_snapshot_id, direction_id)
);

alter table public.campaign_creative_foundation_rule_versions enable row level security;
alter table public.campaign_creative_agent_runs enable row level security;
alter table public.campaign_creative_direction_readiness enable row level security;
alter table public.campaign_creative_foundation_snapshots enable row level security;
alter table public.campaign_creative_foundation_snapshot_items enable row level security;
alter table public.campaign_creative_foundation_rule_versions force row level security;
alter table public.campaign_creative_agent_runs force row level security;
alter table public.campaign_creative_direction_readiness force row level security;
alter table public.campaign_creative_foundation_snapshots force row level security;
alter table public.campaign_creative_foundation_snapshot_items force row level security;

create or replace function public.enforce_campaign_creative_readiness_stale_transition()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if old.readiness_state <> 'READY_FOR_VISUAL_DEVELOPMENT'
     or new.readiness_state <> 'STALE'
     or (to_jsonb(new) - 'readiness_state' - 'stale_at' - 'stale_reason')
        is distinct from
        (to_jsonb(old) - 'readiness_state' - 'stale_at' - 'stale_reason') then
    raise exception using
      errcode = '23514',
      message = 'Creative Direction readiness history is immutable.';
  end if;
  return new;
end;
$$;

create trigger campaign_creative_direction_readiness_stale_transition
before update on public.campaign_creative_direction_readiness
for each row execute function public.enforce_campaign_creative_readiness_stale_transition();

create or replace function public.enforce_campaign_creative_snapshot_stale_transition()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if old.status <> 'READY'
     or new.status <> 'STALE'
     or (to_jsonb(new) - 'status' - 'stale_at' - 'stale_reason')
        is distinct from
        (to_jsonb(old) - 'status' - 'stale_at' - 'stale_reason') then
    raise exception using
      errcode = '23514',
      message = 'Creative Foundation Snapshot history is immutable.';
  end if;
  return new;
end;
$$;

create trigger campaign_creative_foundation_snapshots_stale_transition
before update on public.campaign_creative_foundation_snapshots
for each row execute function public.enforce_campaign_creative_snapshot_stale_transition();

revoke all privileges on table
  public.campaign_creative_foundation_rule_versions,
  public.campaign_creative_agent_runs,
  public.campaign_creative_direction_readiness,
  public.campaign_creative_foundation_snapshots,
  public.campaign_creative_foundation_snapshot_items
from public, anon, authenticated, authenticator, service_role;

grant select on table public.campaign_creative_foundation_rule_versions
  to service_role;
grant select, insert on table public.campaign_creative_agent_runs
  to service_role;
grant select on table public.campaign_creative_direction_readiness
  to service_role;
grant update (readiness_state, stale_at, stale_reason)
  on table public.campaign_creative_direction_readiness to service_role;
grant select on table public.campaign_creative_foundation_snapshots
  to service_role;
grant update (status, stale_at, stale_reason)
  on table public.campaign_creative_foundation_snapshots to service_role;
grant select on table public.campaign_creative_foundation_snapshot_items
  to service_role;

create or replace function public.campaign_creative_direction_content_hash(
  p_title text,
  p_content text
)
returns text
language sql
immutable
security invoker
set search_path = pg_catalog, public
as $$
  select pg_catalog.encode(
    extensions.digest(
      pg_catalog.jsonb_build_object(
        'title', coalesce(p_title, ''),
        'content', coalesce(p_content, '')
      )::text,
      'sha256'
    ),
    'hex'
  );
$$;

create or replace function public.get_current_applicable_campaign_brain_build(
  p_campaign_pilot_id uuid
)
returns table (
  brain_build_id uuid,
  build_number integer,
  vector_store_id text
)
language sql
stable
security invoker
set search_path = pg_catalog, public
as $$
  with required_document_types(document_type, ordinal) as (
    values
      ('CLIENT_BRIEF'::text, 1),
      ('RESEARCH_REPORT'::text, 2),
      ('STRATEGIC_DIAGNOSIS'::text, 3),
      ('CAMPAIGN_STRATEGY'::text, 4),
      ('MEDIA_PLAN'::text, 5)
  )
  select build.id, build.build_number, build.vector_store_id
  from public.campaign_pilot_brain_builds as build
  where build.campaign_pilot_id = p_campaign_pilot_id
    and build.status = 'READY'
    and nullif(btrim(build.vector_store_id), '') is not null
    and (
      select count(*)
      from public.campaign_pilot_brain_build_inputs as input
      where input.brain_build_id = build.id
    ) = 5
    and not exists (
      select 1
      from required_document_types as required
      left join public.campaign_pilot_documents as document
        on document.campaign_pilot_id = p_campaign_pilot_id
       and document.document_type = required.document_type
      left join public.campaign_pilot_document_versions as version
        on version.document_id = document.id
       and version.is_current = true
      left join public.campaign_pilot_brain_build_inputs as input
        on input.brain_build_id = build.id
       and input.document_type = required.document_type
      where document.id is null
         or version.id is null
         or input.id is null
         or input.document_version_id is distinct from version.id
         or input.file_id is distinct from version.file_id
         or input.ingestion_status <> 'READY'
         or nullif(btrim(input.openai_file_id), '') is null
         or nullif(btrim(input.vector_store_file_id), '') is null
         or (
           required.document_type in ('CAMPAIGN_STRATEGY','MEDIA_PLAN')
           and version.review_status <> 'APPROVED'
         )
    )
  order by build.build_number desc
  limit 1;
$$;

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
    raise exception using errcode = '23514', message = 'Section Evaluator runs require one selected Creative Direction.';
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
      and direction.is_selected = true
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

create trigger campaign_creative_agent_runs_scope
before insert on public.campaign_creative_agent_runs
for each row execute function public.enforce_campaign_creative_agent_run_scope();

create or replace function public.enforce_campaign_creative_active_direction_key()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if new.section_key not in (
    'BIG_IDEA','CREATIVE_PLATFORM','CAMPAIGN_THEME','BRAND_NARRATIVE',
    'STORYTELLING','MESSAGING_HIERARCHY','CREATIVE_TERRITORIES'
  ) and new.origin <> 'LEGACY' then
    raise exception using
      errcode = '23514',
      message = 'New Creative Directions require an active Creative Foundation section.';
  end if;
  return new;
end;
$$;

create trigger campaign_creative_directions_active_key
before insert or update of section_key, origin
on public.campaign_creative_directions
for each row execute function public.enforce_campaign_creative_active_direction_key();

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
     or p_direction_id is null or p_ready_by is null
     or p_section_key is null
     or p_section_key not in (
       'BIG_IDEA','CREATIVE_PLATFORM','CAMPAIGN_THEME','BRAND_NARRATIVE',
       'STORYTELLING','MESSAGING_HIERARCHY','CREATIVE_TERRITORIES'
     ) then
    raise exception using errcode = '22023', message = 'Creative Direction readiness is incomplete.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_campaign_pilot_id::text, 0));
  perform pg_advisory_xact_lock(
    hashtextextended(p_creative_brief_id::text || ':' || p_section_key, 0)
  );

  perform 1
  from public.campaign_creative_briefs as brief
  where brief.id = p_creative_brief_id
    and brief.campaign_pilot_id = p_campaign_pilot_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Creative Foundation was not found.';
  end if;

  perform 1 from public.users_profile where id = p_ready_by;
  if not found then
    raise exception using errcode = 'P0002', message = 'Creative Direction ready actor was not found.';
  end if;

  select direction.* into v_direction
  from public.campaign_creative_directions as direction
  where direction.id = p_direction_id
    and direction.creative_brief_id = p_creative_brief_id
    and direction.section_key = p_section_key
    and direction.is_selected = true
  for update;
  if not found then
    raise exception using errcode = '23514', message = 'Only the selected Creative Direction can be readied.';
  end if;

  select applicable.brain_build_id, applicable.vector_store_id
    into v_brain_build_id, v_brain_vector_store_id
  from public.get_current_applicable_campaign_brain_build(
    p_campaign_pilot_id
  ) as applicable;
  if v_brain_build_id is null then
    raise exception using errcode = '23514', message = 'An applicable READY Campaign Brain is required.';
  end if;

  select rule.version, rule.content_hash
    into v_rule_version, v_rule_content_hash
  from public.campaign_creative_foundation_rule_versions as rule
  where rule.is_current = true;
  if v_rule_version is null then
    raise exception using errcode = '23514', message = 'A current Creative Foundation rule version is required.';
  end if;

  if v_direction.origin = 'COPILOT' and not exists (
    select 1
    from public.campaign_creative_messages as message
    join public.campaign_creative_agent_runs as run
      on run.id = message.agent_run_id
    where message.id = v_direction.source_message_id
      and message.role = 'ASSISTANT'
      and run.agent_kind = 'BRAINSTORMER'
      and run.brain_build_id = v_brain_build_id
      and run.campaign_vector_store_id = v_brain_vector_store_id
      and run.rule_version = v_rule_version
      and run.rule_content_hash = v_rule_content_hash
      and run.status = 'COMPLETED'
      and run.evidence_status = 'SUFFICIENT'
      and pg_catalog.jsonb_array_length(run.evidence_refs) > 0
      and message.sources = run.evidence_refs
  ) then
    raise exception using
      errcode = '23514',
      message = 'Copilot Direction provenance does not match the current Campaign Brain.';
  end if;

  v_content_hash := public.campaign_creative_direction_content_hash(
    v_direction.title,
    v_direction.content
  );

  select readiness.id into v_existing_id
  from public.campaign_creative_direction_readiness as readiness
  where readiness.creative_brief_id = p_creative_brief_id
    and readiness.section_key = p_section_key
    and readiness.direction_id = p_direction_id
    and readiness.brain_build_id = v_brain_build_id
    and readiness.brain_vector_store_id = v_brain_vector_store_id
    and readiness.rule_version = v_rule_version
    and readiness.rule_content_hash = v_rule_content_hash
    and readiness.direction_content_hash = v_content_hash
    and readiness.readiness_state = 'READY_FOR_VISUAL_DEVELOPMENT'
  for update;

  if v_existing_id is not null then
    return v_existing_id;
  end if;

  update public.campaign_creative_direction_readiness as readiness
  set readiness_state = 'STALE',
      stale_at = v_now,
      stale_reason = 'Superseded by a new human readiness confirmation.'
  where readiness.creative_brief_id = p_creative_brief_id
    and readiness.section_key = p_section_key
    and readiness.readiness_state = 'READY_FOR_VISUAL_DEVELOPMENT';

  insert into public.campaign_creative_direction_readiness (
    creative_brief_id,
    section_key,
    direction_id,
    brain_build_id,
    brain_vector_store_id,
    rule_version,
    rule_content_hash,
    direction_content_hash,
    readiness_state,
    ready_by,
    ready_at
  )
  values (
    p_creative_brief_id,
    p_section_key,
    p_direction_id,
    v_brain_build_id,
    v_brain_vector_store_id,
    v_rule_version,
    v_rule_content_hash,
    v_content_hash,
    'READY_FOR_VISUAL_DEVELOPMENT',
    p_ready_by,
    v_now
  )
  returning id into v_existing_id;

  return v_existing_id;
end;
$$;

create or replace function public.create_campaign_creative_foundation_snapshot_atomic(
  p_campaign_pilot_id uuid,
  p_creative_brief_id uuid,
  p_created_by uuid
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
    'BIG_IDEA','CREATIVE_PLATFORM','CAMPAIGN_THEME','BRAND_NARRATIVE',
    'STORYTELLING','MESSAGING_HIERARCHY','CREATIVE_TERRITORIES'
  ];
  v_brain_build_id uuid;
  v_brain_vector_store_id text;
  v_brain_inputs jsonb;
  v_rule_version text;
  v_rule_content_hash text;
  v_items jsonb;
  v_item_count integer;
  v_found_section_keys text[];
  v_snapshot_payload jsonb;
  v_snapshot_hash text;
  v_snapshot_id uuid;
  v_snapshot_version integer;
  v_section_key text;
begin
  if p_campaign_pilot_id is null or p_creative_brief_id is null
     or p_created_by is null then
    raise exception using errcode = '22023', message = 'Creative Foundation Snapshot metadata is incomplete.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_campaign_pilot_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended(p_creative_brief_id::text, 0));
  foreach v_section_key in array v_section_keys loop
    perform pg_advisory_xact_lock(
      hashtextextended(p_creative_brief_id::text || ':' || v_section_key, 0)
    );
  end loop;

  perform 1
  from public.campaign_creative_briefs as brief
  where brief.id = p_creative_brief_id
    and brief.campaign_pilot_id = p_campaign_pilot_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Creative Foundation was not found.';
  end if;

  perform 1 from public.users_profile where id = p_created_by;
  if not found then
    raise exception using errcode = 'P0002', message = 'Creative Foundation Snapshot actor was not found.';
  end if;

  perform 1
  from public.campaign_creative_directions as direction
  where direction.creative_brief_id = p_creative_brief_id
    and direction.section_key = any(v_section_keys)
    and direction.is_selected = true
  order by pg_catalog.array_position(v_section_keys, direction.section_key)
  for update;

  perform 1
  from public.campaign_creative_direction_readiness as readiness
  where readiness.creative_brief_id = p_creative_brief_id
    and readiness.section_key = any(v_section_keys)
    and readiness.readiness_state = 'READY_FOR_VISUAL_DEVELOPMENT'
  order by pg_catalog.array_position(v_section_keys, readiness.section_key)
  for update;

  select applicable.brain_build_id, applicable.vector_store_id
    into v_brain_build_id, v_brain_vector_store_id
  from public.get_current_applicable_campaign_brain_build(
    p_campaign_pilot_id
  ) as applicable;
  if v_brain_build_id is null then
    raise exception using errcode = '23514', message = 'An applicable READY Campaign Brain is required.';
  end if;

  select pg_catalog.jsonb_agg(
    pg_catalog.jsonb_build_object(
      'document_type', input.document_type,
      'document_version_id', input.document_version_id,
      'file_id', input.file_id,
      'openai_file_id', input.openai_file_id,
      'vector_store_file_id', input.vector_store_file_id
    ) order by pg_catalog.array_position(
      array['CLIENT_BRIEF','RESEARCH_REPORT','STRATEGIC_DIAGNOSIS','CAMPAIGN_STRATEGY','MEDIA_PLAN']::text[],
      input.document_type
    )
  ) into v_brain_inputs
  from public.campaign_pilot_brain_build_inputs as input
  where input.brain_build_id = v_brain_build_id
    and input.ingestion_status = 'READY';

  if v_brain_inputs is null or pg_catalog.jsonb_array_length(v_brain_inputs) <> 5 then
    raise exception using errcode = '23514', message = 'Campaign Brain input provenance is incomplete.';
  end if;

  select rule.version, rule.content_hash
    into v_rule_version, v_rule_content_hash
  from public.campaign_creative_foundation_rule_versions as rule
  where rule.is_current = true;
  if v_rule_version is null then
    raise exception using errcode = '23514', message = 'A current Creative Foundation rule version is required.';
  end if;

  select
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'section_key', direction.section_key,
        'direction_id', direction.id,
        'readiness_id', readiness.id,
        'title', direction.title,
        'content', direction.content,
        'content_hash', readiness.direction_content_hash,
        'origin', direction.origin,
        'development_state', direction.development_state,
        'source_message_id', direction.source_message_id,
        'agent_run_id', run.id,
        'evidence_refs', coalesce(message.sources, '[]'::jsonb),
        'ready_by', readiness.ready_by,
        'ready_at', readiness.ready_at,
        'rule_version', readiness.rule_version,
        'rule_content_hash', readiness.rule_content_hash,
        'prompt_id', run.prompt_id,
        'prompt_version', run.prompt_version,
        'model', run.model
      ) order by pg_catalog.array_position(v_section_keys, direction.section_key)
    ),
    count(*),
    pg_catalog.array_agg(
      direction.section_key
      order by pg_catalog.array_position(v_section_keys, direction.section_key)
    )
  into v_items, v_item_count, v_found_section_keys
  from public.campaign_creative_directions as direction
  join public.campaign_creative_direction_readiness as readiness
    on readiness.creative_brief_id = direction.creative_brief_id
   and readiness.section_key = direction.section_key
   and readiness.direction_id = direction.id
   and readiness.readiness_state = 'READY_FOR_VISUAL_DEVELOPMENT'
  left join public.campaign_creative_messages as message
    on message.id = direction.source_message_id
  left join public.campaign_creative_agent_runs as run
    on run.id = message.agent_run_id
  where direction.creative_brief_id = p_creative_brief_id
    and direction.section_key = any(v_section_keys)
    and direction.is_selected = true
    and readiness.brain_build_id = v_brain_build_id
    and readiness.brain_vector_store_id = v_brain_vector_store_id
    and readiness.rule_version = v_rule_version
    and readiness.rule_content_hash = v_rule_content_hash
    and readiness.direction_content_hash =
      public.campaign_creative_direction_content_hash(
        direction.title,
        direction.content
      )
    and (
      direction.origin <> 'COPILOT'
      or (
        run.id is not null
        and run.agent_kind = 'BRAINSTORMER'
        and run.brain_build_id = v_brain_build_id
        and run.campaign_vector_store_id = v_brain_vector_store_id
        and run.rule_version = v_rule_version
        and run.rule_content_hash = v_rule_content_hash
        and run.status = 'COMPLETED'
        and run.evidence_status = 'SUFFICIENT'
        and pg_catalog.jsonb_array_length(run.evidence_refs) > 0
        and message.sources = run.evidence_refs
      )
    );

  if v_item_count <> 7 or v_found_section_keys is distinct from v_section_keys then
    raise exception using
      errcode = '23514',
      message = 'All seven selected Creative Directions require current human readiness.';
  end if;

  v_snapshot_payload := pg_catalog.jsonb_build_object(
    'contract_version', 'section-05-v2',
    'campaign_id', p_campaign_pilot_id,
    'creative_brief_id', p_creative_brief_id,
    'brain_build_id', v_brain_build_id,
    'brain_vector_store_id', v_brain_vector_store_id,
    'brain_input_versions', v_brain_inputs,
    'rule_version', v_rule_version,
    'rule_content_hash', v_rule_content_hash,
    'items', v_items
  );
  v_snapshot_hash := pg_catalog.encode(
    extensions.digest(v_snapshot_payload::text, 'sha256'),
    'hex'
  );

  select snapshot.id, snapshot.version_number
    into v_snapshot_id, v_snapshot_version
  from public.campaign_creative_foundation_snapshots as snapshot
  where snapshot.creative_brief_id = p_creative_brief_id
    and snapshot.snapshot_hash = v_snapshot_hash
    and snapshot.status = 'READY'
  for update;

  if v_snapshot_id is not null then
    return query
      select v_snapshot_id, v_snapshot_version, v_snapshot_hash, true;
    return;
  end if;

  update public.campaign_creative_foundation_snapshots as snapshot
  set status = 'STALE',
      stale_at = now(),
      stale_reason = 'Superseded by a newer Creative Foundation Snapshot.'
  where snapshot.creative_brief_id = p_creative_brief_id
    and snapshot.status = 'READY';

  select coalesce(max(snapshot.version_number), 0) + 1
    into v_snapshot_version
  from public.campaign_creative_foundation_snapshots as snapshot
  where snapshot.creative_brief_id = p_creative_brief_id;

  insert into public.campaign_creative_foundation_snapshots (
    campaign_pilot_id,
    creative_brief_id,
    brain_build_id,
    brain_vector_store_id,
    brain_input_versions,
    rule_version,
    rule_content_hash,
    version_number,
    snapshot_hash,
    status,
    created_by
  )
  values (
    p_campaign_pilot_id,
    p_creative_brief_id,
    v_brain_build_id,
    v_brain_vector_store_id,
    v_brain_inputs,
    v_rule_version,
    v_rule_content_hash,
    v_snapshot_version,
    v_snapshot_hash,
    'READY',
    p_created_by
  )
  returning id into v_snapshot_id;

  insert into public.campaign_creative_foundation_snapshot_items (
    foundation_snapshot_id,
    section_key,
    direction_id,
    readiness_id,
    title_snapshot,
    content_snapshot,
    content_hash,
    origin,
    development_state,
    source_message_id,
    agent_run_id,
    evidence_refs,
    ready_by,
    ready_at,
    rule_version,
    rule_content_hash,
    prompt_id,
    prompt_version,
    model
  )
  select
    v_snapshot_id,
    item ->> 'section_key',
    (item ->> 'direction_id')::uuid,
    (item ->> 'readiness_id')::uuid,
    item ->> 'title',
    item ->> 'content',
    item ->> 'content_hash',
    item ->> 'origin',
    item ->> 'development_state',
    nullif(item ->> 'source_message_id', '')::uuid,
    nullif(item ->> 'agent_run_id', '')::uuid,
    item -> 'evidence_refs',
    (item ->> 'ready_by')::uuid,
    (item ->> 'ready_at')::timestamptz,
    item ->> 'rule_version',
    item ->> 'rule_content_hash',
    item ->> 'prompt_id',
    item ->> 'prompt_version',
    item ->> 'model'
  from pg_catalog.jsonb_array_elements(v_items) as item;

  return query
    select v_snapshot_id, v_snapshot_version, v_snapshot_hash, false;
end;
$$;

create or replace function public.invalidate_campaign_creative_foundation_direction_dependency()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_reason text := 'A selected Creative Direction dependency changed.';
begin
  if old.title is distinct from new.title
     or old.content is distinct from new.content
     or old.section_key is distinct from new.section_key
     or old.origin is distinct from new.origin
     or old.source_message_id is distinct from new.source_message_id
     or old.development_state is distinct from new.development_state
     or old.is_selected is distinct from new.is_selected then
    update public.campaign_creative_direction_readiness as readiness
    set readiness_state = 'STALE',
        stale_at = now(),
        stale_reason = v_reason
    where readiness.direction_id = old.id
      and readiness.readiness_state = 'READY_FOR_VISUAL_DEVELOPMENT';

    update public.campaign_creative_foundation_snapshots as snapshot
    set status = 'STALE',
        stale_at = now(),
        stale_reason = v_reason
    where snapshot.status = 'READY'
      and exists (
        select 1
        from public.campaign_creative_foundation_snapshot_items as item
        where item.foundation_snapshot_id = snapshot.id
          and item.direction_id = old.id
      );
  end if;
  return new;
end;
$$;

create trigger campaign_creative_directions_invalidate_foundation
after update of
  title, content, section_key, origin, source_message_id,
  development_state, is_selected
on public.campaign_creative_directions
for each row execute function public.invalidate_campaign_creative_foundation_direction_dependency();

create or replace function public.invalidate_campaign_creative_foundation_readiness_dependency()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if old.readiness_state = 'READY_FOR_VISUAL_DEVELOPMENT'
     and new.readiness_state = 'STALE' then
    update public.campaign_creative_foundation_snapshots as snapshot
    set status = 'STALE',
        stale_at = coalesce(new.stale_at, now()),
        stale_reason = coalesce(
          nullif(btrim(new.stale_reason), ''),
          'Creative Direction human readiness was invalidated.'
        )
    where snapshot.status = 'READY'
      and exists (
        select 1
        from public.campaign_creative_foundation_snapshot_items as item
        where item.foundation_snapshot_id = snapshot.id
          and item.readiness_id = new.id
      );
  end if;
  return new;
end;
$$;

create trigger campaign_creative_direction_readiness_invalidate_foundation
after update of readiness_state
on public.campaign_creative_direction_readiness
for each row execute function public.invalidate_campaign_creative_foundation_readiness_dependency();

create or replace function public.stale_campaign_creative_foundation_for_campaign(
  p_campaign_pilot_id uuid,
  p_reason text
)
returns void
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_brain_build_id uuid;
  v_brain_vector_store_id text;
  v_rule_version text;
  v_rule_content_hash text;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_campaign_pilot_id::text, 0));

  select applicable.brain_build_id, applicable.vector_store_id
    into v_brain_build_id, v_brain_vector_store_id
  from public.get_current_applicable_campaign_brain_build(
    p_campaign_pilot_id
  ) as applicable;

  select rule.version, rule.content_hash
    into v_rule_version, v_rule_content_hash
  from public.campaign_creative_foundation_rule_versions as rule
  where rule.is_current = true;

  update public.campaign_creative_direction_readiness as readiness
  set readiness_state = 'STALE',
      stale_at = now(),
      stale_reason = p_reason
  from public.campaign_creative_briefs as brief
  where readiness.creative_brief_id = brief.id
    and brief.campaign_pilot_id = p_campaign_pilot_id
    and readiness.readiness_state = 'READY_FOR_VISUAL_DEVELOPMENT'
    and (
      v_brain_build_id is null
      or readiness.brain_build_id <> v_brain_build_id
      or readiness.brain_vector_store_id <> v_brain_vector_store_id
      or v_rule_version is null
      or readiness.rule_version <> v_rule_version
      or readiness.rule_content_hash <> v_rule_content_hash
    );

  update public.campaign_creative_foundation_snapshots as snapshot
  set status = 'STALE',
      stale_at = now(),
      stale_reason = p_reason
  where snapshot.campaign_pilot_id = p_campaign_pilot_id
    and snapshot.status = 'READY'
    and (
      v_brain_build_id is null
      or snapshot.brain_build_id <> v_brain_build_id
      or snapshot.brain_vector_store_id <> v_brain_vector_store_id
      or v_rule_version is null
      or snapshot.rule_version <> v_rule_version
      or snapshot.rule_content_hash <> v_rule_content_hash
    );
end;
$$;

create or replace function public.invalidate_campaign_creative_foundation_from_brain_build()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  perform public.stale_campaign_creative_foundation_for_campaign(
    new.campaign_pilot_id,
    'The applicable Campaign Brain build changed.'
  );
  return new;
end;
$$;

create trigger campaign_pilot_brain_builds_invalidate_foundation
after insert or update of status, vector_store_id
on public.campaign_pilot_brain_builds
for each row execute function public.invalidate_campaign_creative_foundation_from_brain_build();

create or replace function public.invalidate_campaign_creative_foundation_from_brain_input()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_campaign_pilot_id uuid;
  v_brain_build_id uuid;
  v_reason text := 'A Campaign Brain input dependency changed.';
begin
  if tg_op = 'DELETE' then
    v_brain_build_id := old.brain_build_id;
  else
    v_brain_build_id := new.brain_build_id;
  end if;

  if tg_op = 'UPDATE'
     and old.document_version_id is not distinct from new.document_version_id
     and old.document_type is not distinct from new.document_type
     and old.file_id is not distinct from new.file_id
     and old.openai_file_id is not distinct from new.openai_file_id
     and old.vector_store_file_id is not distinct from new.vector_store_file_id
     and old.ingestion_status is not distinct from new.ingestion_status then
    return new;
  end if;

  select build.campaign_pilot_id into v_campaign_pilot_id
  from public.campaign_pilot_brain_builds as build
  where build.id = v_brain_build_id;

  if v_campaign_pilot_id is not null then
    perform pg_advisory_xact_lock(
      hashtextextended(v_campaign_pilot_id::text, 0)
    );

    update public.campaign_creative_direction_readiness as readiness
    set readiness_state = 'STALE',
        stale_at = now(),
        stale_reason = v_reason
    from public.campaign_creative_briefs as brief
    where readiness.creative_brief_id = brief.id
      and brief.campaign_pilot_id = v_campaign_pilot_id
      and readiness.brain_build_id = v_brain_build_id
      and readiness.readiness_state = 'READY_FOR_VISUAL_DEVELOPMENT';

    update public.campaign_creative_foundation_snapshots as snapshot
    set status = 'STALE',
        stale_at = now(),
        stale_reason = v_reason
    where snapshot.campaign_pilot_id = v_campaign_pilot_id
      and snapshot.brain_build_id = v_brain_build_id
      and snapshot.status = 'READY';

    perform public.stale_campaign_creative_foundation_for_campaign(
      v_campaign_pilot_id,
      v_reason
    );
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger campaign_pilot_brain_build_inputs_invalidate_foundation
after insert or delete or update of
  document_version_id, document_type, file_id, openai_file_id,
  vector_store_file_id, ingestion_status
on public.campaign_pilot_brain_build_inputs
for each row execute function public.invalidate_campaign_creative_foundation_from_brain_input();

create or replace function public.invalidate_campaign_creative_foundation_from_document_version()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_campaign_pilot_id uuid;
begin
  select document.campaign_pilot_id into v_campaign_pilot_id
  from public.campaign_pilot_documents as document
  where document.id = new.document_id;

  if v_campaign_pilot_id is not null then
    perform public.stale_campaign_creative_foundation_for_campaign(
      v_campaign_pilot_id,
      'A current Campaign document dependency changed.'
    );
  end if;
  return new;
end;
$$;

create trigger campaign_pilot_document_versions_invalidate_foundation
after insert or update of is_current, review_status, file_id
on public.campaign_pilot_document_versions
for each row execute function public.invalidate_campaign_creative_foundation_from_document_version();

create or replace function public.invalidate_campaign_creative_foundation_from_rule_version()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_campaign_pilot_id uuid;
begin
  if old.is_current is distinct from new.is_current
     or old.content is distinct from new.content
     or old.content_hash is distinct from new.content_hash then
    for v_campaign_pilot_id in
      select distinct dependency.campaign_pilot_id
      from (
        select snapshot.campaign_pilot_id
        from public.campaign_creative_foundation_snapshots as snapshot
        where snapshot.status = 'READY'
        union all
        select brief.campaign_pilot_id
        from public.campaign_creative_direction_readiness as readiness
        join public.campaign_creative_briefs as brief
          on brief.id = readiness.creative_brief_id
        where readiness.readiness_state = 'READY_FOR_VISUAL_DEVELOPMENT'
      ) as dependency
    loop
      perform public.stale_campaign_creative_foundation_for_campaign(
        v_campaign_pilot_id,
        'The Creative Foundation rule dependency changed.'
      );
    end loop;
  end if;
  return new;
end;
$$;

create trigger campaign_creative_foundation_rules_invalidate_foundation
after update of is_current, content, content_hash
on public.campaign_creative_foundation_rule_versions
for each row execute function public.invalidate_campaign_creative_foundation_from_rule_version();

revoke all on function public.campaign_creative_direction_content_hash(text, text)
  from public, anon, authenticated, authenticator, service_role;
revoke all on function public.get_current_applicable_campaign_brain_build(uuid)
  from public, anon, authenticated, authenticator, service_role;
revoke all on function public.mark_campaign_creative_direction_ready_atomic(uuid, uuid, text, uuid, uuid)
  from public, anon, authenticated, authenticator, service_role;
revoke all on function public.create_campaign_creative_foundation_snapshot_atomic(uuid, uuid, uuid)
  from public, anon, authenticated, authenticator, service_role;
revoke all on function public.enforce_campaign_creative_readiness_stale_transition()
  from public, anon, authenticated, authenticator, service_role;
revoke all on function public.enforce_campaign_creative_snapshot_stale_transition()
  from public, anon, authenticated, authenticator, service_role;
revoke all on function public.enforce_campaign_creative_agent_run_scope()
  from public, anon, authenticated, authenticator, service_role;
revoke all on function public.enforce_campaign_creative_active_direction_key()
  from public, anon, authenticated, authenticator, service_role;
revoke all on function public.invalidate_campaign_creative_foundation_direction_dependency()
  from public, anon, authenticated, authenticator, service_role;
revoke all on function public.invalidate_campaign_creative_foundation_readiness_dependency()
  from public, anon, authenticated, authenticator, service_role;
revoke all on function public.stale_campaign_creative_foundation_for_campaign(uuid, text)
  from public, anon, authenticated, authenticator, service_role;
revoke all on function public.invalidate_campaign_creative_foundation_from_brain_build()
  from public, anon, authenticated, authenticator, service_role;
revoke all on function public.invalidate_campaign_creative_foundation_from_brain_input()
  from public, anon, authenticated, authenticator, service_role;
revoke all on function public.invalidate_campaign_creative_foundation_from_document_version()
  from public, anon, authenticated, authenticator, service_role;
revoke all on function public.invalidate_campaign_creative_foundation_from_rule_version()
  from public, anon, authenticated, authenticator, service_role;

grant execute on function public.campaign_creative_direction_content_hash(text, text)
  to service_role;
grant execute on function public.get_current_applicable_campaign_brain_build(uuid)
  to service_role;
grant execute on function public.mark_campaign_creative_direction_ready_atomic(uuid, uuid, text, uuid, uuid)
  to service_role;
grant execute on function public.create_campaign_creative_foundation_snapshot_atomic(uuid, uuid, uuid)
  to service_role;
grant execute on function public.stale_campaign_creative_foundation_for_campaign(uuid, text)
  to service_role;

notify pgrst, 'reload schema';
