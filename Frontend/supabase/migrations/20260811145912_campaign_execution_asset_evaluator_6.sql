-- Phase 6A: immutable Campaign execution Asset versions and Evaluator 6.
-- Physical PNG files continue to use campaign_visual_assets and the existing
-- private agent-images bucket. This migration adds only Phase 6 lineage,
-- evaluation evidence, and dependency staleness.

create table public.campaign_execution_asset_rule_versions (
  id uuid primary key default gen_random_uuid(),
  version text not null unique,
  content text not null check (btrim(content) <> ''),
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  vector_store_id text,
  source_manifest jsonb not null check (jsonb_typeof(source_manifest) = 'object'),
  is_current boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index campaign_execution_asset_rule_versions_one_current
  on public.campaign_execution_asset_rule_versions (is_current)
  where is_current;

-- Evaluator 6 remains fail-closed until an authoritative Section 6 rule and
-- rubric package is approved and provisioned by a later migration. Do not seed
-- an inferred rule from implementation requirements.

create or replace function public.enforce_campaign_execution_asset_rule_immutability()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if new.version is distinct from old.version
    or new.content is distinct from old.content
    or new.content_hash is distinct from old.content_hash
    or new.vector_store_id is distinct from old.vector_store_id
    or new.source_manifest is distinct from old.source_manifest
    or new.created_at is distinct from old.created_at
  then
    raise exception using errcode = '23514', message = 'Evaluator 6 rule versions are immutable.';
  end if;
  return new;
end;
$$;

create trigger campaign_execution_asset_rule_versions_enforce_immutable
before update on public.campaign_execution_asset_rule_versions
for each row execute function public.enforce_campaign_execution_asset_rule_immutability();

create table public.campaign_execution_assets (
  id uuid primary key,
  campaign_pilot_id uuid not null references public.campaign_pilots(id) on delete cascade,
  logical_asset_id uuid not null,
  parent_asset_version_id uuid references public.campaign_execution_assets(id),
  source_asset_version_id uuid references public.campaign_execution_assets(id),
  version integer not null check (version > 0),
  origin text not null check (origin in ('UPLOADED', 'GENERATED', 'EDITED')),
  visual_asset_id uuid not null,
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  mime_type text not null check (mime_type = 'image/png'),
  byte_size bigint not null check (byte_size > 0 and byte_size <= 20971520),
  width integer check (width is null or width > 0),
  height integer check (height is null or height > 0),
  rights_status text not null check (
    rights_status in ('OWNED', 'LICENSED', 'CLEARED', 'PROVIDER_TERMS', 'UNKNOWN', 'RESTRICTED')
  ),
  provenance jsonb not null check (jsonb_typeof(provenance) = 'object'),
  asset_type text not null check (asset_type ~ '^[A-Z][A-Z0-9_]{1,63}$'),
  touchpoint text not null check (touchpoint ~ '^[A-Z][A-Z0-9_]{1,63}$'),
  asset_brief jsonb not null check (jsonb_typeof(asset_brief) = 'object'),
  brain_build_id uuid not null references public.campaign_pilot_brain_builds(id),
  campaign_vector_store_id text not null,
  rule_vector_store_id text not null,
  brain_input_snapshot jsonb not null check (jsonb_typeof(brain_input_snapshot) = 'array'),
  foundation_snapshot_id uuid not null references public.campaign_creative_foundation_snapshots(id),
  foundation_snapshot_hash text not null check (foundation_snapshot_hash ~ '^[0-9a-f]{64}$'),
  art_direction_id uuid not null references public.campaign_art_directions(id),
  art_direction_version integer not null check (art_direction_version > 0),
  art_direction_content_hash text not null check (art_direction_content_hash ~ '^[0-9a-f]{64}$'),
  selected_key_visual_concept_ids uuid[] not null,
  selected_key_visual_snapshot jsonb not null check (jsonb_typeof(selected_key_visual_snapshot) = 'array'),
  moodboard_id uuid not null references public.campaign_key_visual_moodboards(id),
  moodboard_version integer not null check (moodboard_version > 0),
  moodboard_manifest_hash text not null check (moodboard_manifest_hash ~ '^[0-9a-f]{64}$'),
  moodboard_evaluation_run_id uuid not null references public.campaign_key_visual_moodboard_runs(id),
  rule_version_id uuid not null references public.campaign_execution_asset_rule_versions(id),
  rule_version text not null,
  rule_content_hash text not null check (rule_content_hash ~ '^[0-9a-f]{64}$'),
  dependency_snapshot jsonb not null check (jsonb_typeof(dependency_snapshot) = 'object'),
  dependency_snapshot_hash text not null check (dependency_snapshot_hash ~ '^[0-9a-f]{64}$'),
  evaluation_state text not null default 'NOT_EVALUATED' check (
    evaluation_state in ('NOT_EVALUATED', 'ALIGNED', 'NEEDS_ATTENTION', 'INSUFFICIENT_EVIDENCE')
  ),
  lifecycle_state text not null default 'DRAFT' check (
    lifecycle_state in ('DRAFT', 'FINALIZED_FOR_PROPOSAL', 'STALE')
  ),
  stale_at timestamptz,
  stale_reason text,
  finalized_by uuid references public.users_profile(id),
  finalized_at timestamptz,
  created_by uuid not null references public.users_profile(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaign_execution_assets_campaign_identity_key
    unique (id, campaign_pilot_id),
  constraint campaign_execution_assets_parent_campaign_fk
    foreign key (parent_asset_version_id, campaign_pilot_id)
    references public.campaign_execution_assets(id, campaign_pilot_id),
  constraint campaign_execution_assets_source_campaign_fk
    foreign key (source_asset_version_id, campaign_pilot_id)
    references public.campaign_execution_assets(id, campaign_pilot_id),
  constraint campaign_execution_assets_chain_version_key
    unique (logical_asset_id, version),
  constraint campaign_execution_assets_visual_asset_campaign_fk
    foreign key (visual_asset_id, campaign_pilot_id)
    references public.campaign_visual_assets(id, campaign_pilot_id),
  constraint campaign_execution_assets_selected_nonempty
    check (cardinality(selected_key_visual_concept_ids) > 0),
  constraint campaign_execution_assets_distinct_vector_stores
    check (
      nullif(btrim(campaign_vector_store_id), '') is not null
      and nullif(btrim(rule_vector_store_id), '') is not null
      and campaign_vector_store_id <> rule_vector_store_id
    ),
  constraint campaign_execution_assets_edited_lineage
    check (origin <> 'EDITED' or parent_asset_version_id is not null),
  constraint campaign_execution_assets_brief_shape check (
    asset_brief ?& array['purpose', 'intended_message', 'touchpoint', 'audience', 'constraints']
    and nullif(btrim(asset_brief->>'purpose'), '') is not null
    and nullif(btrim(asset_brief->>'intended_message'), '') is not null
    and asset_brief->>'touchpoint' = touchpoint
    and coalesce(jsonb_typeof(asset_brief->'audience'), 'missing') in ('string', 'null')
    and jsonb_typeof(asset_brief->'constraints') = 'array'
  ),
  constraint campaign_execution_assets_stale_shape check (
    (lifecycle_state = 'STALE' and stale_at is not null and nullif(btrim(stale_reason), '') is not null)
    or lifecycle_state <> 'STALE'
  ),
  constraint campaign_execution_assets_finalized_shape check (
    lifecycle_state <> 'FINALIZED_FOR_PROPOSAL'
    or (
      evaluation_state = 'ALIGNED'
      and finalized_by is not null
      and finalized_at is not null
      and stale_at is null
    )
  )
);

create index campaign_execution_assets_campaign_state_idx
  on public.campaign_execution_assets (campaign_pilot_id, lifecycle_state, created_at desc);
create index campaign_execution_assets_logical_history_idx
  on public.campaign_execution_assets (logical_asset_id, version desc);
create index campaign_execution_assets_selected_gin_idx
  on public.campaign_execution_assets using gin (selected_key_visual_concept_ids);

create table public.campaign_execution_asset_runs (
  id uuid primary key default gen_random_uuid(),
  campaign_pilot_id uuid not null references public.campaign_pilots(id) on delete cascade,
  execution_asset_id uuid not null,
  evaluator_key text not null default 'EVALUATOR_6' check (evaluator_key = 'EVALUATOR_6'),
  brain_build_id uuid not null references public.campaign_pilot_brain_builds(id),
  campaign_vector_store_id text not null,
  rule_vector_store_id text,
  dependency_snapshot jsonb not null check (jsonb_typeof(dependency_snapshot) = 'object'),
  dependency_snapshot_hash text not null check (dependency_snapshot_hash ~ '^[0-9a-f]{64}$'),
  rule_version_id uuid not null references public.campaign_execution_asset_rule_versions(id),
  rule_version text not null,
  rule_content_hash text not null check (rule_content_hash ~ '^[0-9a-f]{64}$'),
  provider text not null,
  model text not null,
  prompt_version text not null,
  evidence_refs jsonb not null default '[]'::jsonb check (jsonb_typeof(evidence_refs) = 'array'),
  usage jsonb check (usage is null or jsonb_typeof(usage) = 'object'),
  status text not null default 'RUNNING' check (
    status in ('RUNNING', 'COMPLETED', 'FAILED', 'BLOCKED')
  ),
  block_code text,
  sanitized_error text,
  provider_response_id text,
  requested_by uuid not null references public.users_profile(id),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint campaign_execution_asset_runs_asset_campaign_fk
    foreign key (execution_asset_id, campaign_pilot_id)
    references public.campaign_execution_assets(id, campaign_pilot_id)
    on delete cascade,
  constraint campaign_execution_asset_runs_asset_identity_key
    unique (id, execution_asset_id),
  constraint campaign_execution_asset_runs_block_shape check (
    (status = 'BLOCKED' and nullif(btrim(block_code), '') is not null)
    or status <> 'BLOCKED'
  ),
  constraint campaign_execution_asset_runs_completed_store check (
    status <> 'COMPLETED'
    or nullif(btrim(rule_vector_store_id), '') is not null
  )
);

create index campaign_execution_asset_runs_asset_created_idx
  on public.campaign_execution_asset_runs (execution_asset_id, created_at desc);

create table public.campaign_execution_asset_evaluations (
  id uuid primary key default gen_random_uuid(),
  execution_asset_id uuid not null references public.campaign_execution_assets(id) on delete cascade,
  execution_asset_run_id uuid not null,
  status text not null check (status in ('ALIGNED', 'NEEDS_ATTENTION', 'INSUFFICIENT_EVIDENCE')),
  findings jsonb not null check (jsonb_typeof(findings) = 'array'),
  evidence_refs jsonb not null default '[]'::jsonb check (jsonb_typeof(evidence_refs) = 'array'),
  created_at timestamptz not null default now(),
  constraint campaign_execution_asset_evaluations_run_key unique (execution_asset_run_id),
  constraint campaign_execution_asset_evaluations_asset_run_fk
    foreign key (execution_asset_run_id, execution_asset_id)
    references public.campaign_execution_asset_runs(id, execution_asset_id)
    on delete cascade
);

create or replace function public.enforce_campaign_execution_asset_immutability()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if new.campaign_pilot_id is distinct from old.campaign_pilot_id
    or new.logical_asset_id is distinct from old.logical_asset_id
    or new.parent_asset_version_id is distinct from old.parent_asset_version_id
    or new.source_asset_version_id is distinct from old.source_asset_version_id
    or new.version is distinct from old.version
    or new.origin is distinct from old.origin
    or new.visual_asset_id is distinct from old.visual_asset_id
    or new.content_hash is distinct from old.content_hash
    or new.mime_type is distinct from old.mime_type
    or new.byte_size is distinct from old.byte_size
    or new.width is distinct from old.width
    or new.height is distinct from old.height
    or new.rights_status is distinct from old.rights_status
    or new.provenance is distinct from old.provenance
    or new.asset_type is distinct from old.asset_type
    or new.touchpoint is distinct from old.touchpoint
    or new.asset_brief is distinct from old.asset_brief
    or new.brain_build_id is distinct from old.brain_build_id
    or new.campaign_vector_store_id is distinct from old.campaign_vector_store_id
    or new.rule_vector_store_id is distinct from old.rule_vector_store_id
    or new.brain_input_snapshot is distinct from old.brain_input_snapshot
    or new.foundation_snapshot_id is distinct from old.foundation_snapshot_id
    or new.foundation_snapshot_hash is distinct from old.foundation_snapshot_hash
    or new.art_direction_id is distinct from old.art_direction_id
    or new.art_direction_version is distinct from old.art_direction_version
    or new.art_direction_content_hash is distinct from old.art_direction_content_hash
    or new.selected_key_visual_concept_ids is distinct from old.selected_key_visual_concept_ids
    or new.selected_key_visual_snapshot is distinct from old.selected_key_visual_snapshot
    or new.moodboard_id is distinct from old.moodboard_id
    or new.moodboard_version is distinct from old.moodboard_version
    or new.moodboard_manifest_hash is distinct from old.moodboard_manifest_hash
    or new.moodboard_evaluation_run_id is distinct from old.moodboard_evaluation_run_id
    or new.rule_version_id is distinct from old.rule_version_id
    or new.rule_version is distinct from old.rule_version
    or new.rule_content_hash is distinct from old.rule_content_hash
    or new.dependency_snapshot is distinct from old.dependency_snapshot
    or new.dependency_snapshot_hash is distinct from old.dependency_snapshot_hash
    or new.created_by is distinct from old.created_by
  then
    raise exception using errcode = '23514', message = 'Campaign execution Asset versions are immutable.';
  end if;
  if old.lifecycle_state = 'STALE' and new.lifecycle_state <> 'STALE' then
    raise exception using errcode = '23514', message = 'A stale Campaign execution Asset cannot be restored.';
  end if;
  return new;
end;
$$;

create trigger campaign_execution_assets_enforce_immutable
before update on public.campaign_execution_assets
for each row execute function public.enforce_campaign_execution_asset_immutability();

create or replace function public.complete_campaign_execution_asset_evaluation_atomic(
  p_run_id uuid,
  p_campaign_pilot_id uuid,
  p_execution_asset_id uuid,
  p_status text,
  p_findings jsonb,
  p_evidence_refs jsonb,
  p_usage jsonb,
  p_provider_response_id text,
  p_dependency_snapshot_hash text
)
returns uuid
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_run public.campaign_execution_asset_runs%rowtype;
  v_asset public.campaign_execution_assets%rowtype;
begin
  if p_status not in ('ALIGNED', 'NEEDS_ATTENTION', 'INSUFFICIENT_EVIDENCE')
    or jsonb_typeof(p_findings) <> 'array'
    or jsonb_typeof(p_evidence_refs) <> 'array'
    or (p_usage is not null and jsonb_typeof(p_usage) <> 'object')
    or nullif(btrim(p_provider_response_id), '') is null
    or p_dependency_snapshot_hash !~ '^[0-9a-f]{64}$'
  then
    raise exception using errcode = '22023', message = 'Evaluator 6 result is invalid.';
  end if;

  if jsonb_array_length(p_findings) <> 10
    or 10 <> (
      select count(distinct finding.value->>'criterionId')
      from jsonb_array_elements(p_findings) as finding(value)
      where finding.value->>'criterionId' in (
        'STRATEGIC_ALIGNMENT', 'FOUNDATION_ALIGNMENT',
        'ART_DIRECTION_ALIGNMENT', 'KEY_VISUAL_CONTINUITY',
        'ASSET_BRIEF_FIT', 'MESSAGING_ACCURACY',
        'COMPOSITION_LEGIBILITY', 'PRODUCTION_FEASIBILITY',
        'RIGHTS_IP', 'PROVENANCE_EVIDENCE'
      )
    )
    or exists (
      select 1
      from jsonb_array_elements(p_evidence_refs) as evidence(value)
      where jsonb_typeof(evidence.value) <> 'object'
        or nullif(btrim(evidence.value->>'id'), '') is null
    )
  then
    raise exception using errcode = '22023', message = 'Evaluator 6 evidence is invalid.';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_findings) as finding(value)
    where jsonb_typeof(finding.value) <> 'object'
      or nullif(btrim(finding.value->>'criterionId'), '') is null
      or finding.value->>'status' not in ('ALIGNED', 'NEEDS_ATTENTION', 'INSUFFICIENT_EVIDENCE')
      or nullif(btrim(finding.value->>'impact'), '') is null
      or nullif(btrim(finding.value->>'explanation'), '') is null
      or jsonb_typeof(finding.value->'evidenceRefs') <> 'array'
      or exists (
        select 1
        from jsonb_array_elements_text(
          case
            when jsonb_typeof(finding.value->'evidenceRefs') = 'array'
              then finding.value->'evidenceRefs'
            else '[]'::jsonb
          end
        ) finding_ref(ref)
        where nullif(btrim(finding_ref.ref), '') is null
          or not exists (
            select 1
            from jsonb_array_elements(p_evidence_refs) as evidence(value)
            where evidence.value->>'id' = finding_ref.ref
          )
      )
      or case
        when jsonb_typeof(finding.value->'evidenceRefs') = 'array'
          then jsonb_array_length(finding.value->'evidenceRefs') = 0
        else false
      end
  ) then
    raise exception using errcode = '23514', message = 'Evaluator 6 evidence references are not allowlisted.';
  end if;

  if p_status is distinct from (
    case
      when exists (
        select 1 from jsonb_array_elements(p_findings) as finding(value)
        where finding.value->>'status' = 'NEEDS_ATTENTION'
      ) then 'NEEDS_ATTENTION'
      when exists (
        select 1 from jsonb_array_elements(p_findings) as finding(value)
        where finding.value->>'status' = 'INSUFFICIENT_EVIDENCE'
      ) then 'INSUFFICIENT_EVIDENCE'
      else 'ALIGNED'
    end
  ) then
    raise exception using errcode = '23514', message = 'Evaluator 6 status does not match its findings.';
  end if;

  select * into v_run
  from public.campaign_execution_asset_runs
  where id = p_run_id
    and campaign_pilot_id = p_campaign_pilot_id
    and execution_asset_id = p_execution_asset_id
  for update;
  if not found
    or v_run.status <> 'RUNNING'
    or v_run.dependency_snapshot_hash is distinct from p_dependency_snapshot_hash
    or nullif(btrim(v_run.rule_vector_store_id), '') is null
  then
    raise exception using errcode = '23514', message = 'Evaluator 6 run is not current.';
  end if;

  select * into v_asset
  from public.campaign_execution_assets
  where id = p_execution_asset_id
    and campaign_pilot_id = p_campaign_pilot_id
  for update;
  if not found
    or v_asset.lifecycle_state = 'STALE'
    or v_asset.dependency_snapshot_hash is distinct from p_dependency_snapshot_hash
  then
    raise exception using errcode = '23514', message = 'Campaign execution Asset dependencies changed.';
  end if;

  insert into public.campaign_execution_asset_evaluations (
    execution_asset_id,
    execution_asset_run_id,
    status,
    findings,
    evidence_refs
  ) values (
    p_execution_asset_id,
    p_run_id,
    p_status,
    p_findings,
    p_evidence_refs
  );

  update public.campaign_execution_assets
  set evaluation_state = p_status, updated_at = now()
  where id = p_execution_asset_id;

  update public.campaign_execution_asset_runs
  set status = 'COMPLETED',
      evidence_refs = p_evidence_refs,
      usage = p_usage,
      provider_response_id = p_provider_response_id,
      completed_at = now()
  where id = p_run_id;

  return p_execution_asset_id;
end;
$$;

create or replace function public.create_campaign_execution_asset_version_atomic(
  p_execution_asset_id uuid,
  p_campaign_pilot_id uuid,
  p_logical_asset_id uuid,
  p_parent_asset_version_id uuid,
  p_source_asset_version_id uuid,
  p_origin text,
  p_visual_asset_id uuid,
  p_asset_bucket_id text,
  p_asset_storage_path text,
  p_content_hash text,
  p_mime_type text,
  p_byte_size bigint,
  p_width integer,
  p_height integer,
  p_rights_status text,
  p_provenance jsonb,
  p_asset_type text,
  p_touchpoint text,
  p_asset_brief jsonb,
  p_brain_build_id uuid,
  p_campaign_vector_store_id text,
  p_rule_vector_store_id text,
  p_brain_input_snapshot jsonb,
  p_foundation_snapshot_id uuid,
  p_foundation_snapshot_hash text,
  p_art_direction_id uuid,
  p_art_direction_version integer,
  p_art_direction_content_hash text,
  p_selected_key_visual_concept_ids uuid[],
  p_selected_key_visual_snapshot jsonb,
  p_moodboard_id uuid,
  p_moodboard_version integer,
  p_moodboard_manifest_hash text,
  p_moodboard_evaluation_run_id uuid,
  p_rule_version_id uuid,
  p_rule_version text,
  p_rule_content_hash text,
  p_dependency_snapshot jsonb,
  p_dependency_snapshot_hash text,
  p_created_by uuid
)
returns uuid
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_brain record;
  v_brain_inputs jsonb;
  v_foundation public.campaign_creative_foundation_snapshots%rowtype;
  v_art public.campaign_art_directions%rowtype;
  v_selected_ids uuid[];
  v_selected_snapshot jsonb;
  v_selected_dependency jsonb;
  v_selection_versions jsonb;
  v_moodboard public.campaign_key_visual_moodboards%rowtype;
  v_rule public.campaign_execution_asset_rule_versions%rowtype;
  v_parent public.campaign_execution_assets%rowtype;
  v_source public.campaign_execution_assets%rowtype;
  v_version integer;
begin
  if p_origin is null
    or p_origin not in ('UPLOADED', 'GENERATED', 'EDITED')
    or p_provenance is null
    or jsonb_typeof(p_provenance) <> 'object'
    or p_asset_brief is null
    or jsonb_typeof(p_asset_brief) <> 'object'
    or not (p_asset_brief ?& array['purpose', 'intended_message', 'touchpoint', 'audience', 'constraints'])
    or jsonb_typeof(p_asset_brief->'constraints') <> 'array'
    or p_asset_type !~ '^[A-Z][A-Z0-9_]{1,63}$'
    or p_touchpoint !~ '^[A-Z][A-Z0-9_]{1,63}$'
    or jsonb_typeof(p_brain_input_snapshot) <> 'array'
    or jsonb_typeof(p_selected_key_visual_snapshot) <> 'array'
    or jsonb_typeof(p_dependency_snapshot) <> 'object'
    or p_dependency_snapshot_hash !~ '^[0-9a-f]{64}$'
  then
    raise exception using errcode = '22023', message = 'Campaign execution Asset input is invalid.';
  end if;

  if nullif(btrim(p_rule_vector_store_id), '') is null
    or p_rule_vector_store_id = p_campaign_vector_store_id
  then
    raise exception using errcode = '22023', message = 'Evaluator 6 rule retrieval is invalid.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_campaign_pilot_id::text, 0));

  if not exists (select 1 from public.campaign_pilots where id = p_campaign_pilot_id)
    or not exists (select 1 from public.users_profile where id = p_created_by)
  then
    raise exception using errcode = 'P0002', message = 'Campaign execution Asset scope was not found.';
  end if;

  select * into v_brain
  from public.get_current_applicable_campaign_brain_build(p_campaign_pilot_id);
  if not found
    or v_brain.brain_build_id is distinct from p_brain_build_id
    or v_brain.vector_store_id is distinct from p_campaign_vector_store_id
  then
    raise exception using errcode = '23514', message = 'An applicable READY Campaign Brain is required.';
  end if;

  select jsonb_agg(
    jsonb_build_object(
      'documentType', input.document_type,
      'documentVersionId', input.document_version_id,
      'fileId', input.file_id,
      'openaiFileId', input.openai_file_id,
      'vectorStoreFileId', input.vector_store_file_id
    ) order by array_position(
      array[
        'CLIENT_BRIEF', 'RESEARCH_REPORT', 'STRATEGIC_DIAGNOSIS',
        'CAMPAIGN_STRATEGY', 'MEDIA_PLAN'
      ]::text[],
      input.document_type
    )
  ) into v_brain_inputs
  from public.campaign_pilot_brain_build_inputs input
  where input.brain_build_id = p_brain_build_id
    and input.ingestion_status = 'READY'
    and input.openai_file_id is not null
    and input.vector_store_file_id is not null;
  if jsonb_array_length(coalesce(v_brain_inputs, '[]'::jsonb)) <> 5
    or v_brain_inputs is distinct from p_brain_input_snapshot
  then
    raise exception using errcode = '23514', message = 'The exact five Campaign Brain inputs are required.';
  end if;

  select * into v_foundation
  from public.campaign_creative_foundation_snapshots
  where id = p_foundation_snapshot_id
    and campaign_pilot_id = p_campaign_pilot_id
  for share;
  if not found
    or v_foundation.status <> 'READY'
    or v_foundation.snapshot_hash is distinct from p_foundation_snapshot_hash
    or v_foundation.brain_build_id is distinct from p_brain_build_id
    or v_foundation.brain_vector_store_id is distinct from p_campaign_vector_store_id
    or 6 <> (
      select count(*)
      from public.campaign_creative_foundation_snapshot_items item
      where item.foundation_snapshot_id = v_foundation.id
    )
    or exists (
      select 1
      from public.campaign_creative_foundation_snapshot_items item
      where item.foundation_snapshot_id = v_foundation.id
        and item.section_key not in (
          'BIG_IDEA', 'CAMPAIGN_THEME', 'BRAND_NARRATIVE', 'STORYTELLING',
          'MESSAGING_HIERARCHY', 'CREATIVE_TERRITORIES'
        )
    )
  then
    raise exception using errcode = '23514', message = 'The exact confirmed six-section Foundation Snapshot is required.';
  end if;

  select * into v_art
  from public.campaign_art_directions
  where id = p_art_direction_id
    and campaign_pilot_id = p_campaign_pilot_id
  for share;
  if not found
    or v_art.status <> 'READY_FOR_KEY_VISUALS'
    or v_art.version is distinct from p_art_direction_version
    or v_art.content_hash is distinct from p_art_direction_content_hash
    or v_art.foundation_snapshot_id is distinct from p_foundation_snapshot_id
    or v_art.foundation_snapshot_hash is distinct from p_foundation_snapshot_hash
    or v_art.brain_build_id is distinct from p_brain_build_id
    or v_art.campaign_vector_store_id is distinct from p_campaign_vector_store_id
  then
    raise exception using errcode = '23514', message = 'The exact READY Art Direction is required.';
  end if;

  select
    coalesce(array_agg(candidate.id order by candidate.id), array[]::uuid[]),
    coalesce(jsonb_agg(
      jsonb_build_object(
        'id', candidate.id,
        'version', candidate.version,
        'selectionVersion', candidate.selection_version,
        'title', candidate.title,
        'visualBrief', candidate.visual_brief,
        'visionManifest', candidate.vision_manifest,
        'manifestHash', candidate.manifest_hash,
        'assetId', candidate.asset_id,
        'rightsStatus', candidate.rights_status,
        'provenance', candidate.provenance
      ) order by candidate.id
    ), '[]'::jsonb),
    coalesce(jsonb_agg(
      jsonb_build_object(
        'id', candidate.id,
        'version', candidate.version,
        'selectionVersion', candidate.selection_version,
        'manifestHash', candidate.manifest_hash,
        'assetId', candidate.asset_id
      ) order by candidate.id
    ), '[]'::jsonb),
    coalesce(
      jsonb_object_agg(candidate.id::text, candidate.selection_version),
      '{}'::jsonb
    )
  into v_selected_ids, v_selected_snapshot, v_selected_dependency, v_selection_versions
  from public.campaign_key_visual_concepts candidate
  where candidate.campaign_pilot_id = p_campaign_pilot_id
    and candidate.art_direction_id = p_art_direction_id
    and candidate.foundation_snapshot_id = p_foundation_snapshot_id
    and candidate.status = 'ACTIVE'
    and candidate.selected_for_moodboard
    and candidate.rights_status in ('OWNED', 'LICENSED', 'CLEARED', 'PROVIDER_TERMS');
  if cardinality(v_selected_ids) = 0
    or v_selected_ids is distinct from p_selected_key_visual_concept_ids
    or v_selected_snapshot is distinct from p_selected_key_visual_snapshot
  then
    raise exception using errcode = '23514', message = 'The exact current human-selected Key Visual versions are required.';
  end if;

  select * into v_moodboard
  from public.campaign_key_visual_moodboards
  where id = p_moodboard_id
    and campaign_pilot_id = p_campaign_pilot_id
  for share;
  if not found
    or v_moodboard.status <> 'READY_FOR_PROPOSAL'
    or v_moodboard.version is distinct from p_moodboard_version
    or v_moodboard.manifest_hash is distinct from p_moodboard_manifest_hash
    or v_moodboard.brain_build_id is distinct from p_brain_build_id
    or v_moodboard.campaign_vector_store_id is distinct from p_campaign_vector_store_id
    or v_moodboard.foundation_snapshot_id is distinct from p_foundation_snapshot_id
    or v_moodboard.foundation_snapshot_hash is distinct from p_foundation_snapshot_hash
    or v_moodboard.art_direction_id is distinct from p_art_direction_id
    or v_moodboard.art_direction_version is distinct from p_art_direction_version
    or v_moodboard.art_direction_content_hash is distinct from p_art_direction_content_hash
    or v_moodboard.selected_key_visual_concept_ids is distinct from v_selected_ids
    or v_moodboard.selected_key_visual_selection_versions is distinct from v_selection_versions
    or v_moodboard.evaluation_state not in ('ALIGNED', 'NEEDS_ATTENTION')
    or v_moodboard.rights_status <> 'ACCEPTABLE'
    or v_moodboard.ready_by is null
    or v_moodboard.ready_at is null
    or not exists (
      select 1
      from public.campaign_key_visual_moodboard_runs run
      where run.id = p_moodboard_evaluation_run_id
        and run.moodboard_id = v_moodboard.id
        and run.agent_kind = 'VISION_EVALUATOR'
        and run.status = 'COMPLETED'
        and run.brain_build_id = p_brain_build_id
        and run.campaign_vector_store_id = p_campaign_vector_store_id
        and run.foundation_snapshot_id = p_foundation_snapshot_id
        and run.art_direction_id = p_art_direction_id
        and run.selected_key_visual_concept_ids = v_selected_ids
    )
  then
    raise exception using errcode = '23514', message = 'The exact human-confirmed READY_FOR_PROPOSAL Moodboard is required.';
  end if;

  select * into v_rule
  from public.campaign_execution_asset_rule_versions
  where id = p_rule_version_id
  for share;
  if not found
    or not v_rule.is_current
    or v_rule.version is distinct from p_rule_version
    or v_rule.content_hash is distinct from p_rule_content_hash
    or v_rule.vector_store_id is distinct from p_rule_vector_store_id
  then
    raise exception using errcode = '23514', message = 'The current Evaluator 6 rule version is required.';
  end if;

  if p_dependency_snapshot->>'contractVersion' is distinct from 'campaign-execution-asset-v1'
    or p_dependency_snapshot#>>'{campaignBrain,buildId}' is distinct from p_brain_build_id::text
    or p_dependency_snapshot#>>'{campaignBrain,vectorStoreId}' is distinct from p_campaign_vector_store_id
    or p_dependency_snapshot#>'{campaignBrain,inputs}' is distinct from p_brain_input_snapshot
    or p_dependency_snapshot#>>'{creativeFoundation,snapshotId}' is distinct from p_foundation_snapshot_id::text
    or p_dependency_snapshot#>>'{creativeFoundation,version}' is distinct from v_foundation.version_number::text
    or p_dependency_snapshot#>>'{creativeFoundation,snapshotHash}' is distinct from p_foundation_snapshot_hash
    or p_dependency_snapshot#>>'{artDirection,id}' is distinct from p_art_direction_id::text
    or p_dependency_snapshot#>>'{artDirection,version}' is distinct from p_art_direction_version::text
    or p_dependency_snapshot#>>'{artDirection,contentHash}' is distinct from p_art_direction_content_hash
    or p_dependency_snapshot->'selectedKeyVisuals' is distinct from v_selected_dependency
    or p_dependency_snapshot#>>'{moodboard,id}' is distinct from p_moodboard_id::text
    or p_dependency_snapshot#>>'{moodboard,version}' is distinct from p_moodboard_version::text
    or p_dependency_snapshot#>>'{moodboard,manifestHash}' is distinct from p_moodboard_manifest_hash
    or p_dependency_snapshot#>>'{moodboard,evaluationRunId}' is distinct from p_moodboard_evaluation_run_id::text
    or p_dependency_snapshot#>>'{evaluator6Rules,id}' is distinct from p_rule_version_id::text
    or p_dependency_snapshot#>>'{evaluator6Rules,version}' is distinct from p_rule_version
    or p_dependency_snapshot#>>'{evaluator6Rules,contentHash}' is distinct from p_rule_content_hash
    or p_dependency_snapshot#>>'{evaluator6Rules,vectorStoreId}' is distinct from p_rule_vector_store_id
  then
    raise exception using errcode = '23514', message = 'Campaign execution Asset dependency snapshot is inconsistent.';
  end if;

  if p_asset_bucket_id is distinct from 'agent-images'
    or p_asset_storage_path is null
    or p_asset_storage_path not like (
      'campaigns/' || p_campaign_pilot_id::text || '/execution-assets/%'
    )
    or position('..' in p_asset_storage_path) > 0
    or position(E'\\' in p_asset_storage_path) > 0
    or p_content_hash !~ '^[0-9a-f]{64}$'
    or p_mime_type is distinct from 'image/png'
    or p_byte_size is null
    or p_byte_size <= 0
    or p_byte_size > 20971520
    or p_width is null
    or p_width <= 0
    or p_height is null
    or p_height <= 0
  then
    raise exception using errcode = '22023', message = 'Campaign execution Asset file metadata is invalid.';
  end if;

  if p_parent_asset_version_id is null then
    v_version := 1;
  else
    select * into v_parent
    from public.campaign_execution_assets
    where id = p_parent_asset_version_id
      and campaign_pilot_id = p_campaign_pilot_id
    for share;
    if not found
      or v_parent.logical_asset_id is distinct from p_logical_asset_id
      or v_parent.lifecycle_state = 'STALE'
      or exists (
        select 1
        from public.campaign_execution_assets newer
        where newer.logical_asset_id = p_logical_asset_id
          and newer.version > v_parent.version
      )
    then
      raise exception using errcode = '23514', message = 'Campaign execution Asset parent version is invalid.';
    end if;
    v_version := v_parent.version + 1;
  end if;

  if p_source_asset_version_id is not null then
    select * into v_source
    from public.campaign_execution_assets
    where id = p_source_asset_version_id
      and campaign_pilot_id = p_campaign_pilot_id
    for share;
    if not found then
      raise exception using errcode = '23514', message = 'Campaign execution source Asset is cross-Campaign or missing.';
    end if;
  end if;

  insert into public.campaign_visual_assets (
    id,
    campaign_pilot_id,
    bucket_id,
    storage_path,
    sha256,
    mime_type,
    byte_size,
    width,
    height,
    provenance,
    rights_status,
    created_by
  ) values (
    p_visual_asset_id,
    p_campaign_pilot_id,
    p_asset_bucket_id,
    p_asset_storage_path,
    p_content_hash,
    p_mime_type,
    p_byte_size,
    p_width,
    p_height,
    p_provenance,
    p_rights_status,
    p_created_by
  );

  insert into public.campaign_execution_assets (
    id,
    campaign_pilot_id,
    logical_asset_id,
    parent_asset_version_id,
    source_asset_version_id,
    version,
    origin,
    visual_asset_id,
    content_hash,
    mime_type,
    byte_size,
    width,
    height,
    rights_status,
    provenance,
    asset_type,
    touchpoint,
    asset_brief,
    brain_build_id,
    campaign_vector_store_id,
    rule_vector_store_id,
    brain_input_snapshot,
    foundation_snapshot_id,
    foundation_snapshot_hash,
    art_direction_id,
    art_direction_version,
    art_direction_content_hash,
    selected_key_visual_concept_ids,
    selected_key_visual_snapshot,
    moodboard_id,
    moodboard_version,
    moodboard_manifest_hash,
    moodboard_evaluation_run_id,
    rule_version_id,
    rule_version,
    rule_content_hash,
    dependency_snapshot,
    dependency_snapshot_hash,
    created_by
  ) values (
    p_execution_asset_id,
    p_campaign_pilot_id,
    p_logical_asset_id,
    p_parent_asset_version_id,
    p_source_asset_version_id,
    v_version,
    p_origin,
    p_visual_asset_id,
    p_content_hash,
    p_mime_type,
    p_byte_size,
    p_width,
    p_height,
    p_rights_status,
    p_provenance,
    p_asset_type,
    p_touchpoint,
    p_asset_brief,
    p_brain_build_id,
    p_campaign_vector_store_id,
    p_rule_vector_store_id,
    p_brain_input_snapshot,
    p_foundation_snapshot_id,
    p_foundation_snapshot_hash,
    p_art_direction_id,
    p_art_direction_version,
    p_art_direction_content_hash,
    v_selected_ids,
    p_selected_key_visual_snapshot,
    p_moodboard_id,
    p_moodboard_version,
    p_moodboard_manifest_hash,
    p_moodboard_evaluation_run_id,
    p_rule_version_id,
    p_rule_version,
    p_rule_content_hash,
    p_dependency_snapshot,
    p_dependency_snapshot_hash,
    p_created_by
  );

  return p_execution_asset_id;
end;
$$;

create or replace function public.stale_campaign_execution_assets_for_dependency()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if tg_table_name = 'campaign_pilot_brain_builds' then
    if new.status = 'READY' then
      update public.campaign_execution_assets
      set lifecycle_state = 'STALE', stale_at = coalesce(stale_at, now()),
          stale_reason = coalesce(stale_reason, 'CAMPAIGN_BRAIN_CHANGED'), updated_at = now()
      where campaign_pilot_id = new.campaign_pilot_id
        and brain_build_id <> new.id
        and lifecycle_state <> 'STALE';
    elsif old.status = 'READY' and new.status <> 'READY' then
      update public.campaign_execution_assets
      set lifecycle_state = 'STALE', stale_at = coalesce(stale_at, now()),
          stale_reason = coalesce(stale_reason, 'CAMPAIGN_BRAIN_CHANGED'), updated_at = now()
      where brain_build_id = new.id and lifecycle_state <> 'STALE';
    end if;
  elsif tg_table_name = 'campaign_creative_foundation_snapshots'
    and (new.status <> 'READY' or new.snapshot_hash is distinct from old.snapshot_hash)
  then
    update public.campaign_execution_assets
    set lifecycle_state = 'STALE', stale_at = coalesce(stale_at, now()),
        stale_reason = coalesce(stale_reason, 'FOUNDATION_CHANGED'), updated_at = now()
    where foundation_snapshot_id = new.id and lifecycle_state <> 'STALE';
  elsif tg_table_name = 'campaign_art_directions' then
    if new.status = 'READY_FOR_KEY_VISUALS'
      and old.status is distinct from 'READY_FOR_KEY_VISUALS'
    then
      update public.campaign_execution_assets
      set lifecycle_state = 'STALE', stale_at = coalesce(stale_at, now()),
          stale_reason = coalesce(stale_reason, 'ART_DIRECTION_CHANGED'), updated_at = now()
      where campaign_pilot_id = new.campaign_pilot_id
        and art_direction_id <> new.id
        and lifecycle_state <> 'STALE';
    elsif new.status <> 'READY_FOR_KEY_VISUALS'
      or new.content_hash is distinct from old.content_hash
    then
      update public.campaign_execution_assets
      set lifecycle_state = 'STALE', stale_at = coalesce(stale_at, now()),
          stale_reason = coalesce(stale_reason, 'ART_DIRECTION_CHANGED'), updated_at = now()
      where art_direction_id = new.id and lifecycle_state <> 'STALE';
    end if;
  elsif tg_table_name = 'campaign_key_visual_concepts' then
    update public.campaign_execution_assets
    set lifecycle_state = 'STALE', stale_at = coalesce(stale_at, now()),
        stale_reason = coalesce(stale_reason, 'KEY_VISUAL_SELECTION_CHANGED'), updated_at = now()
    where campaign_pilot_id = new.campaign_pilot_id and lifecycle_state <> 'STALE';
  elsif tg_table_name = 'campaign_key_visual_moodboards' then
    if new.status = 'READY_FOR_PROPOSAL'
      and old.status is distinct from 'READY_FOR_PROPOSAL'
    then
      update public.campaign_execution_assets
      set lifecycle_state = 'STALE', stale_at = coalesce(stale_at, now()),
          stale_reason = coalesce(stale_reason, 'MOODBOARD_CHANGED'), updated_at = now()
      where campaign_pilot_id = new.campaign_pilot_id
        and moodboard_id <> new.id
        and lifecycle_state <> 'STALE';
    elsif new.status <> 'READY_FOR_PROPOSAL'
      or new.evaluation_state is distinct from old.evaluation_state
      or new.manifest_hash is distinct from old.manifest_hash
    then
      update public.campaign_execution_assets
      set lifecycle_state = 'STALE', stale_at = coalesce(stale_at, now()),
          stale_reason = coalesce(stale_reason, 'MOODBOARD_CHANGED'), updated_at = now()
      where moodboard_id = new.id and lifecycle_state <> 'STALE';
    end if;
  end if;
  return new;
end;
$$;

create trigger campaign_brain_stales_execution_assets
after update of status on public.campaign_pilot_brain_builds
for each row when (old.status is distinct from new.status)
execute function public.stale_campaign_execution_assets_for_dependency();

create trigger campaign_foundation_stales_execution_assets
after update of status, snapshot_hash on public.campaign_creative_foundation_snapshots
for each row
execute function public.stale_campaign_execution_assets_for_dependency();

create trigger campaign_art_direction_stales_execution_assets
after update of status, content_hash on public.campaign_art_directions
for each row
execute function public.stale_campaign_execution_assets_for_dependency();

create trigger campaign_key_visual_stales_execution_assets
after update of status, selected_for_moodboard, selection_version, manifest_hash
on public.campaign_key_visual_concepts
for each row when (
  old.status is distinct from new.status
  or old.selected_for_moodboard is distinct from new.selected_for_moodboard
  or old.selection_version is distinct from new.selection_version
  or old.manifest_hash is distinct from new.manifest_hash
)
execute function public.stale_campaign_execution_assets_for_dependency();

create trigger campaign_moodboard_stales_execution_assets
after update of status, evaluation_state, manifest_hash on public.campaign_key_visual_moodboards
for each row
execute function public.stale_campaign_execution_assets_for_dependency();

create or replace function public.stale_campaign_execution_assets_for_rule_change()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'UPDATE' and old.is_current and not new.is_current then
    update public.campaign_execution_assets
    set lifecycle_state = 'STALE', stale_at = coalesce(stale_at, now()),
        stale_reason = coalesce(stale_reason, 'EVALUATOR_6_RULES_CHANGED'), updated_at = now()
    where rule_version_id = old.id and lifecycle_state <> 'STALE';
  elsif new.is_current then
    update public.campaign_execution_assets
    set lifecycle_state = 'STALE', stale_at = coalesce(stale_at, now()),
        stale_reason = coalesce(stale_reason, 'EVALUATOR_6_RULES_CHANGED'), updated_at = now()
    where rule_version_id <> new.id and lifecycle_state <> 'STALE';
  end if;
  return new;
end;
$$;

create trigger campaign_execution_asset_rule_change_stales_assets
after insert or update of is_current on public.campaign_execution_asset_rule_versions
for each row execute function public.stale_campaign_execution_assets_for_rule_change();

alter table public.campaign_execution_asset_rule_versions enable row level security;
alter table public.campaign_execution_asset_rule_versions force row level security;
alter table public.campaign_execution_assets enable row level security;
alter table public.campaign_execution_assets force row level security;
alter table public.campaign_execution_asset_runs enable row level security;
alter table public.campaign_execution_asset_runs force row level security;
alter table public.campaign_execution_asset_evaluations enable row level security;
alter table public.campaign_execution_asset_evaluations force row level security;

revoke all privileges on table
  public.campaign_execution_asset_rule_versions,
  public.campaign_execution_assets,
  public.campaign_execution_asset_runs,
  public.campaign_execution_asset_evaluations
from public, anon, authenticated, authenticator, service_role;

grant select on public.campaign_execution_asset_rule_versions to service_role;
grant select, insert, update on public.campaign_execution_assets to service_role;
grant select, insert, update on public.campaign_execution_asset_runs to service_role;
grant select, insert on public.campaign_execution_asset_evaluations to service_role;

revoke all on function public.create_campaign_execution_asset_version_atomic(
  uuid, uuid, uuid, uuid, uuid, text, uuid, text, text, text, text, bigint,
  integer, integer, text, jsonb, text, text, jsonb, uuid, text, text, jsonb, uuid,
  text, uuid, integer, text, uuid[], jsonb, uuid, integer, text, uuid, uuid,
  text, text, jsonb, text, uuid
) from public, anon, authenticated;

grant execute on function public.create_campaign_execution_asset_version_atomic(
  uuid, uuid, uuid, uuid, uuid, text, uuid, text, text, text, text, bigint,
  integer, integer, text, jsonb, text, text, jsonb, uuid, text, text, jsonb, uuid,
  text, uuid, integer, text, uuid[], jsonb, uuid, integer, text, uuid, uuid,
  text, text, jsonb, text, uuid
) to service_role;

revoke all on function public.complete_campaign_execution_asset_evaluation_atomic(
  uuid, uuid, uuid, text, jsonb, jsonb, jsonb, text, text
) from public, anon, authenticated;

grant execute on function public.complete_campaign_execution_asset_evaluation_atomic(
  uuid, uuid, uuid, text, jsonb, jsonb, jsonb, text, text
) to service_role;
