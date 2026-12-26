-- Creative Development (stage 06): build and evaluate Creative Assets.
--
-- Three changes, all additive to the existing Evaluator 6 pipeline:
--   1. A data-driven Asset type catalog. The set of Creative Asset types is not
--      settled — types will be added, renamed and retired — so it lives in a
--      table rather than an enum or a TypeScript union. Changing the catalog
--      must never require a migration or a deploy.
--   2. Text Assets. Copywriting, Film Script and Art Direction are Creative
--      Assets too, but the table was image-only. Text now travels the same
--      versioning, evaluation and finalization path as an image.
--   3. Finalization. The schema already reserved FINALIZED_FOR_PROPOSAL with a
--      correct shape constraint, but nothing could set it, so a finished Asset
--      had no way to reach the Proposal Builder.

-- 1 ---------------------------------------------------------------- catalog

create table public.campaign_creative_asset_types (
  key text primary key check (key ~ '^[A-Z][A-Z0-9_]{1,63}$'),
  label text not null check (btrim(label) <> ''),
  -- TEXT Assets are written; IMAGE Assets are uploaded or generated. The kind
  -- decides which editor the workspace shows and which evaluation path runs.
  kind text not null check (kind in ('TEXT', 'IMAGE')),
  guidance text not null default '',
  -- The touchpoint this type normally executes against. Filling it here is what
  -- lets the workspace ask for a type and nothing else.
  default_touchpoint text not null
    check (default_touchpoint ~ '^[A-Z][A-Z0-9_]{1,63}$'),
  sort_order integer not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaign_creative_asset_types_sort_key unique (sort_order)
);

comment on table public.campaign_creative_asset_types is
  'Catalog of Creative Development Asset types. Rows are editable operational data, not a fixed contract.';

insert into public.campaign_creative_asset_types (key, label, kind, guidance, default_touchpoint, sort_order) values
  ('COPYWRITING', 'Copywriting', 'TEXT',
   'Headlines, body copy and calls to action in the approved campaign voice.', 'CAMPAIGN_MESSAGING', 1),
  ('ART_DIRECTION', 'Art Direction', 'TEXT',
   'The written visual contract: grammar, palette, light, composition and constraints.', 'VISUAL_SYSTEM', 2),
  ('MOODBOARD', 'Moodboard', 'IMAGE',
   'Reference imagery that fixes the visual world before execution.', 'VISUAL_SYSTEM', 3),
  ('KEY_VISUAL', 'Key Visual', 'IMAGE',
   'The single defining campaign image every other Asset descends from.', 'MASTER_VISUAL', 4),
  ('STORYBOARD', 'Storyboard', 'IMAGE',
   'Frame-by-frame narrative for a film or motion execution.', 'FILM', 5),
  ('FILM_SCRIPT', 'Film Script', 'TEXT',
   'Scene, dialogue and voice-over script for a film execution.', 'FILM', 6),
  ('MOTION_DESIGN', 'Motion Design', 'IMAGE',
   'Animated treatment, transitions and kinetic behaviour.', 'FILM', 7),
  ('GRAPHIC_DESIGN', 'Graphic Design', 'IMAGE',
   'Layout and graphic execution across the selected touchpoints.', 'PRINT', 8),
  ('PHOTOGRAPHY_DIRECTION', 'Photography Direction', 'TEXT',
   'Casting, styling, location, lens and lighting direction for the shoot.', 'PHOTOGRAPHY', 9),
  ('ILLUSTRATION', 'Illustration', 'IMAGE',
   'Illustrated execution consistent with the approved visual language.', 'PRINT', 10),
  ('CGI_3D', 'CGI / 3D', 'IMAGE',
   'Rendered or three-dimensional execution.', 'FILM', 11),
  ('UX_UI', 'UX / UI', 'IMAGE',
   'Interface screens and interaction states for a digital touchpoint.', 'DIGITAL', 12),
  ('LANDING_PAGE', 'Landing Page', 'IMAGE',
   'The campaign landing experience.', 'DIGITAL', 13),
  ('DIGITAL_ASSETS', 'Digital Assets', 'IMAGE',
   'Banners, social cuts and other distributable digital executions.', 'DIGITAL', 14);

alter table public.campaign_creative_asset_types enable row level security;
alter table public.campaign_creative_asset_types force row level security;

revoke all privileges on table public.campaign_creative_asset_types
from public, anon, authenticated, authenticator, service_role;

grant select, insert, update on table public.campaign_creative_asset_types to service_role;

-- 2 ------------------------------------------------------------ text Assets

alter table public.campaign_execution_assets
  add column content_text text;

comment on column public.campaign_execution_assets.content_text is
  'Body of a TEXT Creative Asset. Null for IMAGE Assets, which live in storage.';

-- An IMAGE Asset keeps its stored object; a TEXT Asset has no visual.
alter table public.campaign_execution_assets
  alter column visual_asset_id drop not null;

alter table public.campaign_execution_assets
  drop constraint if exists campaign_execution_assets_mime_type_check;

do $$
declare
  v_constraint text;
begin
  -- The inline mime check was created with a generated name; find and drop it
  -- rather than guessing, so this migration is safe to re-run.
  select conname into v_constraint
  from pg_catalog.pg_constraint
  where conrelid = 'public.campaign_execution_assets'::regclass
    and contype = 'c'
    and pg_catalog.pg_get_constraintdef(oid) ilike '%mime_type%image/png%';
  if v_constraint is not null then
    execute format(
      'alter table public.campaign_execution_assets drop constraint %I',
      v_constraint
    );
  end if;
end;
$$;

alter table public.campaign_execution_assets
  add constraint campaign_execution_assets_mime_check check (
    mime_type in ('image/png', 'text/markdown')
  );

-- Exactly one shape: a stored image, or a written body. Never both, never
-- neither — otherwise an "Asset" could exist with nothing in it.
alter table public.campaign_execution_assets
  add constraint campaign_execution_assets_content_shape check (
    (
      mime_type = 'image/png'
      and visual_asset_id is not null
      and content_text is null
    )
    or (
      mime_type = 'text/markdown'
      and visual_asset_id is null
      and nullif(btrim(content_text), '') is not null
      and width is null
      and height is null
    )
  );

-- content_text is written once, by the creating transaction, and is frozen
-- from then on like every other part of an Asset version.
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
  if old.content_text is not null
    and new.content_text is distinct from old.content_text
  then
    raise exception using errcode = '23514', message = 'Campaign execution Asset versions are immutable.';
  end if;
  if old.lifecycle_state = 'STALE' and new.lifecycle_state <> 'STALE' then
    raise exception using errcode = '23514', message = 'A stale Campaign execution Asset cannot be restored.';
  end if;
  return new;
end;
$$;

-- Thin wrapper so a TEXT Asset is created and populated in one transaction.
-- It reuses the existing creation RPC for every dependency and integrity check
-- rather than duplicating that logic.
create or replace function public.create_campaign_execution_text_asset_atomic(
  p_execution_asset_id uuid,
  p_campaign_pilot_id uuid,
  p_logical_asset_id uuid,
  p_parent_asset_version_id uuid,
  p_source_asset_version_id uuid,
  p_origin text,
  p_content_text text,
  p_content_hash text,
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
security definer
set search_path = pg_catalog, public
as $$
declare
  v_body text := btrim(coalesce(p_content_text, ''));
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
  if v_body = ''
    or char_length(v_body) > 40000
    or p_content_hash is distinct from pg_catalog.encode(
      extensions.digest(pg_catalog.convert_to(v_body, 'UTF8'), 'sha256'),
      'hex'
    )
    or p_origin is null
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
    raise exception using errcode = '22023',
      message = 'Campaign text Asset input is invalid.';
  end if;

  if not exists (
    select 1
    from public.campaign_creative_asset_types as type
    where type.key = p_asset_type
      and type.kind = 'TEXT'
      and type.is_active
  ) then
    raise exception using errcode = '22023',
      message = 'This Creative Asset type does not accept written content.';
  end if;

  if nullif(btrim(p_rule_vector_store_id), '') is null
    or p_rule_vector_store_id = p_campaign_vector_store_id
  then
    raise exception using errcode = '22023',
      message = 'Evaluator 6 rule retrieval is invalid.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_campaign_pilot_id::text, 0));

  if not exists (select 1 from public.campaign_pilots where id = p_campaign_pilot_id)
    or not exists (select 1 from public.users_profile where id = p_created_by)
  then
    raise exception using errcode = 'P0002',
      message = 'Campaign execution Asset scope was not found.';
  end if;

  select * into v_brain
  from public.get_current_applicable_campaign_brain_build(p_campaign_pilot_id);
  if not found
    or v_brain.brain_build_id is distinct from p_brain_build_id
    or v_brain.vector_store_id is distinct from p_campaign_vector_store_id
  then
    raise exception using errcode = '23514',
      message = 'An applicable READY Campaign Brain is required.';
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
    raise exception using errcode = '23514',
      message = 'The exact five Campaign Brain inputs are required.';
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
    raise exception using errcode = '23514',
      message = 'The exact confirmed six-section Foundation Snapshot is required.';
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
    raise exception using errcode = '23514',
      message = 'The exact READY Art Direction is required.';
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
    raise exception using errcode = '23514',
      message = 'The exact current human-selected Key Visual versions are required.';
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
    raise exception using errcode = '23514',
      message = 'The exact human-confirmed READY_FOR_PROPOSAL Moodboard is required.';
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
    raise exception using errcode = '23514',
      message = 'The current Evaluator 6 rule version is required.';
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
    raise exception using errcode = '23514',
      message = 'Campaign execution Asset dependency snapshot is inconsistent.';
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
      raise exception using errcode = '23514',
        message = 'Campaign execution Asset parent version is invalid.';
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
      raise exception using errcode = '23514',
        message = 'Campaign execution source Asset is cross-Campaign or missing.';
    end if;
  end if;

  insert into public.campaign_execution_assets (
    id,
    campaign_pilot_id,
    logical_asset_id,
    parent_asset_version_id,
    source_asset_version_id,
    version,
    origin,
    content_text,
    content_hash,
    mime_type,
    byte_size,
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
    v_body,
    p_content_hash,
    'text/markdown',
    pg_catalog.octet_length(v_body),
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

revoke all on function public.create_campaign_execution_text_asset_atomic(
  uuid, uuid, uuid, uuid, uuid, text, text, text, text, jsonb, text, text, jsonb,
  uuid, text, text, jsonb, uuid, text, uuid, integer, text, uuid[], jsonb, uuid,
  integer, text, uuid, uuid, text, text, jsonb, text, uuid
) from public, anon, authenticated, authenticator;

grant execute on function public.create_campaign_execution_text_asset_atomic(
  uuid, uuid, uuid, uuid, uuid, text, text, text, text, jsonb, text, text, jsonb,
  uuid, text, text, jsonb, uuid, text, uuid, integer, text, uuid[], jsonb, uuid,
  integer, text, uuid, uuid, text, text, jsonb, text, uuid
) to service_role;

-- 3 ----------------------------------------------------------- finalization

-- Finalizing is what hands a finished Asset to the Proposal Builder. The
-- table's finalized shape constraint already demands an ALIGNED evaluation and
-- a recorded actor; this makes that reachable, and refuses everything else.
create or replace function public.finalize_campaign_execution_asset_atomic(
  p_campaign_pilot_id uuid,
  p_execution_asset_id uuid,
  p_finalized_by uuid
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_asset public.campaign_execution_assets%rowtype;
  v_now timestamptz := now();
begin
  perform pg_advisory_xact_lock(hashtextextended(p_execution_asset_id::text, 0));

  select asset.* into v_asset
  from public.campaign_execution_assets as asset
  where asset.id = p_execution_asset_id
    and asset.campaign_pilot_id = p_campaign_pilot_id
  for update;

  if not found then
    raise exception using errcode = 'P0002',
      message = 'Creative Asset not found.';
  end if;

  if not exists (select 1 from public.users_profile where id = p_finalized_by) then
    raise exception using errcode = 'P0002', message = 'Actor was not found.';
  end if;

  if v_asset.lifecycle_state = 'FINALIZED_FOR_PROPOSAL' then
    raise exception using errcode = '23505',
      message = 'This Creative Asset is already final.';
  end if;

  if v_asset.lifecycle_state = 'STALE' then
    raise exception using errcode = '23514',
      message = 'This Creative Asset version is stale. Evaluate the current version instead.';
  end if;

  if v_asset.evaluation_state <> 'ALIGNED' then
    raise exception using errcode = '23514',
      message = 'Only an Asset that Evaluator 6 found aligned can be finalized.';
  end if;

  -- One final version per logical Asset: a second finalize would make the
  -- Proposal ambiguous about which version it carries.
  if exists (
    select 1
    from public.campaign_execution_assets as sibling
    where sibling.logical_asset_id = v_asset.logical_asset_id
      and sibling.id <> v_asset.id
      and sibling.lifecycle_state = 'FINALIZED_FOR_PROPOSAL'
  ) then
    raise exception using errcode = '23505',
      message = 'Another version of this Creative Asset is already final.';
  end if;

  update public.campaign_execution_assets
  set lifecycle_state = 'FINALIZED_FOR_PROPOSAL',
      finalized_by = p_finalized_by,
      finalized_at = v_now,
      updated_at = v_now
  where id = v_asset.id;

  return v_asset.id;
end;
$$;

revoke all on function public.finalize_campaign_execution_asset_atomic(uuid, uuid, uuid)
from public, anon, authenticated, authenticator;

grant execute on function public.finalize_campaign_execution_asset_atomic(uuid, uuid, uuid)
to service_role;
