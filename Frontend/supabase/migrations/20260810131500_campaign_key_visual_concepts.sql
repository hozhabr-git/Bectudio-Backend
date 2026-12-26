-- Phase B: immutable Key Visual Concept candidates, manifests, evaluations,
-- human selection, and dependency staleness. Server/service-role only.

create table public.campaign_visual_assets (
  id uuid primary key,
  campaign_pilot_id uuid not null references public.campaign_pilots(id) on delete cascade,
  bucket_id text not null,
  storage_path text not null unique,
  sha256 text not null,
  mime_type text not null,
  byte_size bigint not null check (byte_size > 0 and byte_size <= 20971520),
  width integer check (width is null or width > 0),
  height integer check (height is null or height > 0),
  provenance jsonb not null,
  rights_status text not null check (rights_status in ('OWNED', 'LICENSED', 'CLEARED', 'PROVIDER_TERMS', 'UNKNOWN', 'RESTRICTED')),
  created_by uuid not null references public.users_profile(id),
  created_at timestamptz not null default now(),
  constraint campaign_visual_assets_campaign_identity_key unique (id, campaign_pilot_id),
  constraint campaign_visual_assets_png_only check (mime_type = 'image/png'),
  constraint campaign_visual_assets_provenance_object check (jsonb_typeof(provenance) = 'object')
);

create index campaign_visual_assets_campaign_created_idx
  on public.campaign_visual_assets (campaign_pilot_id, created_at desc);

create table public.campaign_key_visual_concepts (
  id uuid primary key default gen_random_uuid(),
  campaign_pilot_id uuid not null references public.campaign_pilots(id) on delete cascade,
  brain_build_id uuid not null references public.campaign_pilot_brain_builds(id),
  campaign_vector_store_id text not null,
  foundation_snapshot_id uuid not null references public.campaign_creative_foundation_snapshots(id),
  foundation_snapshot_hash text not null,
  art_direction_id uuid not null references public.campaign_art_directions(id),
  art_direction_version integer not null check (art_direction_version > 0),
  art_direction_content_hash text not null,
  concept_chain_id uuid not null,
  parent_key_visual_concept_id uuid references public.campaign_key_visual_concepts(id),
  version integer not null check (version > 0),
  title text not null check (btrim(title) <> ''),
  visual_brief jsonb not null,
  asset_id uuid not null,
  origin text not null check (origin in ('USER', 'COPILOT')),
  route text not null check (route in ('TEXT_TO_IMAGE', 'UPLOAD')),
  provider text not null,
  model text not null,
  prompt_version text not null,
  rule_version text not null,
  rule_content_hash text not null,
  evidence_refs jsonb not null default '[]'::jsonb,
  provenance jsonb not null,
  rights_status text not null check (rights_status in ('OWNED', 'LICENSED', 'CLEARED', 'PROVIDER_TERMS', 'UNKNOWN', 'RESTRICTED')),
  vision_manifest jsonb not null,
  manifest_hash text not null,
  evaluation_state text not null default 'NOT_EVALUATED'
    check (evaluation_state in ('NOT_EVALUATED', 'ALIGNED', 'NEEDS_ATTENTION', 'INSUFFICIENT_EVIDENCE')),
  selected_for_moodboard boolean not null default false,
  selection_version integer not null default 0 check (selection_version >= 0),
  selected_by uuid references public.users_profile(id),
  selected_at timestamptz,
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'STALE')),
  stale_at timestamptz,
  stale_reason text,
  created_by uuid not null references public.users_profile(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaign_key_visual_concepts_asset_campaign_fk
    foreign key (asset_id, campaign_pilot_id)
    references public.campaign_visual_assets(id, campaign_pilot_id),
  constraint campaign_key_visual_concepts_chain_version_key unique (concept_chain_id, version),
  constraint campaign_key_visual_concepts_visual_brief_object check (jsonb_typeof(visual_brief) = 'object'),
  constraint campaign_key_visual_concepts_evidence_array check (jsonb_typeof(evidence_refs) = 'array'),
  constraint campaign_key_visual_concepts_provenance_object check (jsonb_typeof(provenance) = 'object'),
  constraint campaign_key_visual_concepts_manifest_object check (jsonb_typeof(vision_manifest) = 'object'),
  constraint campaign_key_visual_concepts_selection_state check (
    (selected_for_moodboard and selected_by is not null and selected_at is not null and selection_version > 0)
    or (not selected_for_moodboard)
  )
);

create index campaign_key_visual_concepts_scope_idx
  on public.campaign_key_visual_concepts (campaign_pilot_id, art_direction_id, status, created_at desc);
create index campaign_key_visual_concepts_selected_idx
  on public.campaign_key_visual_concepts (campaign_pilot_id, selected_for_moodboard, status)
  where selected_for_moodboard;

create table public.campaign_key_visual_runs (
  id uuid primary key default gen_random_uuid(),
  campaign_pilot_id uuid not null references public.campaign_pilots(id) on delete cascade,
  key_visual_concept_id uuid references public.campaign_key_visual_concepts(id) on delete set null,
  route text not null check (route in ('TEXT_TO_IMAGE', 'VISION_EVALUATE')),
  brain_build_id uuid not null references public.campaign_pilot_brain_builds(id),
  campaign_vector_store_id text not null,
  foundation_snapshot_id uuid not null references public.campaign_creative_foundation_snapshots(id),
  art_direction_id uuid not null references public.campaign_art_directions(id),
  rule_version text not null,
  rule_content_hash text not null,
  provider text not null,
  model text not null,
  prompt_version text not null,
  user_intent text,
  evidence_refs jsonb not null default '[]'::jsonb,
  status text not null default 'RUNNING' check (status in ('RUNNING', 'COMPLETED', 'FAILED', 'BLOCKED')),
  sanitized_error text,
  provider_response_id text,
  requested_by uuid not null references public.users_profile(id),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint campaign_key_visual_runs_evidence_array check (jsonb_typeof(evidence_refs) = 'array')
);

create table public.campaign_key_visual_evaluations (
  id uuid primary key default gen_random_uuid(),
  campaign_key_visual_concept_id uuid not null references public.campaign_key_visual_concepts(id) on delete cascade,
  campaign_key_visual_run_id uuid not null references public.campaign_key_visual_runs(id) on delete cascade,
  status text not null check (status in ('ALIGNED', 'NEEDS_ATTENTION', 'INSUFFICIENT_EVIDENCE')),
  findings jsonb not null check (jsonb_typeof(findings) = 'array'),
  evidence_refs jsonb not null default '[]'::jsonb check (jsonb_typeof(evidence_refs) = 'array'),
  created_at timestamptz not null default now()
);

create table public.campaign_key_visual_selection_events (
  id uuid primary key default gen_random_uuid(),
  campaign_pilot_id uuid not null references public.campaign_pilots(id) on delete cascade,
  key_visual_concept_id uuid not null references public.campaign_key_visual_concepts(id) on delete cascade,
  selected boolean not null,
  selection_version integer not null check (selection_version > 0),
  actor_id uuid not null references public.users_profile(id),
  created_at timestamptz not null default now(),
  constraint campaign_key_visual_selection_event_version_key
    unique (key_visual_concept_id, selection_version)
);

create or replace function public.enforce_campaign_visual_asset_immutability()
returns trigger language plpgsql security invoker set search_path = pg_catalog, public as $$
begin
  raise exception using errcode = '23514', message = 'Visual assets are immutable.';
end;
$$;
create trigger campaign_visual_assets_immutable before update on public.campaign_visual_assets
for each row execute function public.enforce_campaign_visual_asset_immutability();

create or replace function public.enforce_campaign_key_visual_concept_immutability()
returns trigger language plpgsql security invoker set search_path = pg_catalog, public as $$
begin
  if new.campaign_pilot_id is distinct from old.campaign_pilot_id
    or new.brain_build_id is distinct from old.brain_build_id
    or new.campaign_vector_store_id is distinct from old.campaign_vector_store_id
    or new.foundation_snapshot_id is distinct from old.foundation_snapshot_id
    or new.foundation_snapshot_hash is distinct from old.foundation_snapshot_hash
    or new.art_direction_id is distinct from old.art_direction_id
    or new.art_direction_version is distinct from old.art_direction_version
    or new.art_direction_content_hash is distinct from old.art_direction_content_hash
    or new.concept_chain_id is distinct from old.concept_chain_id
    or new.parent_key_visual_concept_id is distinct from old.parent_key_visual_concept_id
    or new.version is distinct from old.version or new.title is distinct from old.title
    or new.visual_brief is distinct from old.visual_brief or new.asset_id is distinct from old.asset_id
    or new.origin is distinct from old.origin or new.route is distinct from old.route
    or new.provider is distinct from old.provider or new.model is distinct from old.model
    or new.prompt_version is distinct from old.prompt_version
    or new.rule_version is distinct from old.rule_version
    or new.rule_content_hash is distinct from old.rule_content_hash
    or new.evidence_refs is distinct from old.evidence_refs
    or new.provenance is distinct from old.provenance or new.rights_status is distinct from old.rights_status
    or new.vision_manifest is distinct from old.vision_manifest or new.manifest_hash is distinct from old.manifest_hash
    or new.created_by is distinct from old.created_by
  then raise exception using errcode = '23514', message = 'Key Visual Concept versions are immutable.';
  end if;
  if old.status = 'STALE' and new.status <> 'STALE' then
    raise exception using errcode = '23514', message = 'A stale Key Visual Concept cannot be restored.';
  end if;
  return new;
end;
$$;
create trigger campaign_key_visual_concepts_enforce_immutable
before update on public.campaign_key_visual_concepts
for each row execute function public.enforce_campaign_key_visual_concept_immutability();

create or replace function public.create_campaign_key_visual_concept_atomic(
  p_candidate_id uuid, p_campaign_pilot_id uuid, p_brain_build_id uuid,
  p_campaign_vector_store_id text, p_foundation_snapshot_id uuid,
  p_foundation_snapshot_hash text, p_art_direction_id uuid,
  p_art_direction_version integer, p_art_direction_content_hash text,
  p_concept_chain_id uuid, p_parent_key_visual_concept_id uuid, p_title text,
  p_visual_brief jsonb, p_asset_id uuid, p_asset_bucket_id text,
  p_asset_storage_path text, p_asset_sha256 text, p_asset_mime_type text,
  p_asset_byte_size bigint, p_asset_width integer, p_asset_height integer,
  p_origin text, p_route text,
  p_provider text, p_model text, p_prompt_version text, p_rule_version text,
  p_rule_content_hash text, p_evidence_refs jsonb, p_provenance jsonb,
  p_rights_status text, p_vision_manifest jsonb, p_created_by uuid
) returns uuid language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  v_snapshot public.campaign_creative_foundation_snapshots%rowtype;
  v_art public.campaign_art_directions%rowtype;
  v_asset public.campaign_visual_assets%rowtype;
  v_brain record;
  v_version integer;
  v_required_brief text[] := array['core_concept','subject_structure','material_texture','palette','lighting','composition_framing','typography','pattern_visual_language','mood_narrative','production_notes'];
  v_required_manifest text[] := array['asset_id','hash','mime','dimensions','provenance','rights_status','parent_ids','subject_structure','material_texture','palette','lighting','composition_framing','typography_ocr','pattern_visual_language','mood_narrative','evidence','model_version'];
begin
  if p_origin not in ('USER','COPILOT') or p_route not in ('TEXT_TO_IMAGE','UPLOAD')
    or p_rights_status not in ('OWNED','LICENSED','CLEARED','PROVIDER_TERMS')
    or jsonb_typeof(p_visual_brief) <> 'object' or not (p_visual_brief ?& v_required_brief)
    or jsonb_typeof(p_vision_manifest) <> 'object' or not (p_vision_manifest ?& v_required_manifest)
    or jsonb_typeof(p_evidence_refs) <> 'array' or jsonb_typeof(p_provenance) <> 'object'
  then raise exception using errcode = '22023', message = 'Key Visual Concept input is invalid.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_campaign_pilot_id::text, 0));
  select * into v_snapshot from public.campaign_creative_foundation_snapshots
    where id=p_foundation_snapshot_id and campaign_pilot_id=p_campaign_pilot_id for share;
  if not found or v_snapshot.status <> 'READY' or v_snapshot.snapshot_hash is distinct from p_foundation_snapshot_hash
    or v_snapshot.brain_build_id is distinct from p_brain_build_id then
    raise exception using errcode='23514', message='A current Foundation Snapshot is required.';
  end if;
  select * into v_art from public.campaign_art_directions
    where id=p_art_direction_id and campaign_pilot_id=p_campaign_pilot_id for share;
  if not found or v_art.status <> 'READY_FOR_KEY_VISUALS' or v_art.version <> p_art_direction_version
    or v_art.content_hash is distinct from p_art_direction_content_hash
    or v_art.foundation_snapshot_id is distinct from p_foundation_snapshot_id then
    raise exception using errcode='23514', message='An exact READY_FOR_KEY_VISUALS Art Direction is required.';
  end if;
  select * into v_brain from public.get_current_applicable_campaign_brain_build(p_campaign_pilot_id);
  if not found or v_brain.brain_build_id is distinct from p_brain_build_id
    or v_brain.vector_store_id is distinct from p_campaign_vector_store_id then
    raise exception using errcode='23514', message='An applicable Campaign Brain is required.';
  end if;
  if p_asset_bucket_id <> 'agent-images'
    or p_asset_storage_path not like ('campaigns/' || p_campaign_pilot_id::text || '/key-visuals/%')
    or p_asset_mime_type <> 'image/png' or p_asset_byte_size <= 0 or p_asset_byte_size > 20971520
    or p_asset_width <= 0 or p_asset_height <= 0 then
    raise exception using errcode='22023', message='Visual asset metadata is invalid.';
  end if;
  insert into public.campaign_visual_assets (
    id,campaign_pilot_id,bucket_id,storage_path,sha256,mime_type,byte_size,width,height,
    provenance,rights_status,created_by
  ) values (
    p_asset_id,p_campaign_pilot_id,p_asset_bucket_id,p_asset_storage_path,p_asset_sha256,
    p_asset_mime_type,p_asset_byte_size,p_asset_width,p_asset_height,p_provenance,p_rights_status,p_created_by
  );
  select * into v_asset from public.campaign_visual_assets where id=p_asset_id;
  if v_asset.sha256 is distinct from (p_vision_manifest->>'hash')
    or v_asset.mime_type is distinct from (p_vision_manifest->>'mime')
    or v_asset.rights_status is distinct from p_rights_status
    or p_vision_manifest->>'asset_id' is distinct from p_asset_id::text then
    raise exception using errcode='23514', message='Visual asset manifest does not match the owned asset.';
  end if;
  if p_parent_key_visual_concept_id is null then v_version := 1;
  else
    select version + 1 into v_version from public.campaign_key_visual_concepts
      where id=p_parent_key_visual_concept_id and campaign_pilot_id=p_campaign_pilot_id
        and concept_chain_id=p_concept_chain_id;
    if not found then raise exception using errcode='23514', message='Key Visual parent chain is invalid.'; end if;
  end if;
  insert into public.campaign_key_visual_concepts (
    id,campaign_pilot_id,brain_build_id,campaign_vector_store_id,foundation_snapshot_id,
    foundation_snapshot_hash,art_direction_id,art_direction_version,art_direction_content_hash,
    concept_chain_id,parent_key_visual_concept_id,version,title,visual_brief,asset_id,origin,route,
    provider,model,prompt_version,rule_version,rule_content_hash,evidence_refs,provenance,
    rights_status,vision_manifest,manifest_hash,created_by
  ) values (
    p_candidate_id,p_campaign_pilot_id,p_brain_build_id,p_campaign_vector_store_id,p_foundation_snapshot_id,
    p_foundation_snapshot_hash,p_art_direction_id,p_art_direction_version,p_art_direction_content_hash,
    p_concept_chain_id,p_parent_key_visual_concept_id,v_version,btrim(p_title),p_visual_brief,p_asset_id,p_origin,p_route,
    p_provider,p_model,p_prompt_version,p_rule_version,p_rule_content_hash,p_evidence_refs,p_provenance,
    p_rights_status,p_vision_manifest,
    encode(extensions.digest(pg_catalog.convert_to(p_vision_manifest::text,'UTF8'),'sha256'),'hex'),p_created_by
  );
  return p_candidate_id;
end;
$$;

create or replace function public.select_campaign_key_visual_for_moodboard_atomic(
  p_campaign_pilot_id uuid, p_key_visual_concept_id uuid, p_selected boolean, p_actor_id uuid
) returns integer language plpgsql security invoker set search_path = pg_catalog, public as $$
declare v_candidate public.campaign_key_visual_concepts%rowtype; v_version integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_campaign_pilot_id::text,0));
  select * into v_candidate from public.campaign_key_visual_concepts
    where id=p_key_visual_concept_id and campaign_pilot_id=p_campaign_pilot_id for update;
  if not found or v_candidate.status <> 'ACTIVE' then
    raise exception using errcode='23514', message='A current Key Visual Concept is required.';
  end if;
  if p_selected and v_candidate.rights_status not in ('OWNED','LICENSED','CLEARED','PROVIDER_TERMS') then
    raise exception using errcode='23514', message='Acceptable provenance and rights are required.';
  end if;
  if not exists(select 1 from public.users_profile where id=p_actor_id) then
    raise exception using errcode='P0002', message='Selection actor not found.';
  end if;
  v_version := v_candidate.selection_version + 1;
  update public.campaign_key_visual_concepts set selected_for_moodboard=p_selected,
    selection_version=v_version, selected_by=p_actor_id, selected_at=now(), updated_at=now()
    where id=v_candidate.id;
  insert into public.campaign_key_visual_selection_events
    (campaign_pilot_id,key_visual_concept_id,selected,selection_version,actor_id)
    values(p_campaign_pilot_id,v_candidate.id,p_selected,v_version,p_actor_id);
  return v_version;
end;
$$;

-- Exactly one Art Direction can be the current READY version. Marking a new
-- version ready preserves, but stales, the previous version and its concepts.
create unique index campaign_art_directions_one_ready_per_campaign
  on public.campaign_art_directions(campaign_pilot_id)
  where status='READY_FOR_KEY_VISUALS';

create or replace function public.mark_campaign_art_direction_ready_for_key_visuals_atomic(
  p_campaign_pilot_id uuid, p_art_direction_id uuid, p_ready_by uuid
) returns uuid language plpgsql security invoker set search_path=pg_catalog,public as $$
declare v_art public.campaign_art_directions%rowtype; v_snapshot public.campaign_creative_foundation_snapshots%rowtype; v_brain record;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_campaign_pilot_id::text,0));
  select * into v_art from public.campaign_art_directions where id=p_art_direction_id and campaign_pilot_id=p_campaign_pilot_id for update;
  if not found then raise exception using errcode='P0002', message='Art Direction not found.'; end if;
  if v_art.status='STALE' then raise exception using errcode='23514', message='A stale Art Direction cannot become ready.'; end if;
  if v_art.status<>'DRAFT' then raise exception using errcode='23514', message='Art Direction is already finalized.'; end if;
  if not exists(select 1 from public.users_profile where id=p_ready_by) then raise exception using errcode='P0002', message='Art Direction approver not found.'; end if;
  select * into v_snapshot from public.campaign_creative_foundation_snapshots where id=v_art.foundation_snapshot_id for share;
  if not found or v_snapshot.status<>'READY' or v_snapshot.snapshot_hash is distinct from v_art.foundation_snapshot_hash then
    raise exception using errcode='23514', message='Art Direction Foundation Snapshot is stale.'; end if;
  select * into v_brain from public.get_current_applicable_campaign_brain_build(p_campaign_pilot_id);
  if not found or v_brain.brain_build_id is distinct from v_art.brain_build_id or v_brain.vector_store_id is distinct from v_art.campaign_vector_store_id then
    raise exception using errcode='23514', message='Art Direction Campaign Brain is no longer applicable.'; end if;
  update public.campaign_art_directions set status='STALE',ready_by=null,ready_at=null,stale_at=now(),
    stale_reason='SUPERSEDED_BY_READY_ART_DIRECTION',updated_at=now()
    where campaign_pilot_id=p_campaign_pilot_id and status='READY_FOR_KEY_VISUALS' and id<>v_art.id;
  update public.campaign_art_directions set status='READY_FOR_KEY_VISUALS',ready_by=p_ready_by,ready_at=now(),updated_at=now() where id=v_art.id;
  return v_art.id;
end;
$$;

create or replace function public.invalidate_key_visual_concepts_for_art_direction()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
  if new.status='STALE' and old.status is distinct from 'STALE' then
    update public.campaign_key_visual_concepts set status='STALE',selected_for_moodboard=false,
      selected_by=null,selected_at=null,stale_at=now(),stale_reason='ART_DIRECTION_STALE',updated_at=now()
      where art_direction_id=new.id and status<>'STALE';
  end if;
  return new;
end;
$$;
create trigger campaign_art_directions_invalidate_key_visuals
after update of status on public.campaign_art_directions
for each row execute function public.invalidate_key_visual_concepts_for_art_direction();

alter table public.campaign_visual_assets enable row level security; alter table public.campaign_visual_assets force row level security;
alter table public.campaign_key_visual_concepts enable row level security; alter table public.campaign_key_visual_concepts force row level security;
alter table public.campaign_key_visual_runs enable row level security; alter table public.campaign_key_visual_runs force row level security;
alter table public.campaign_key_visual_evaluations enable row level security; alter table public.campaign_key_visual_evaluations force row level security;
alter table public.campaign_key_visual_selection_events enable row level security; alter table public.campaign_key_visual_selection_events force row level security;

revoke all privileges on table public.campaign_visual_assets,public.campaign_key_visual_concepts,
  public.campaign_key_visual_runs,public.campaign_key_visual_evaluations,
  public.campaign_key_visual_selection_events from public,anon,authenticated,authenticator,service_role;
grant select,insert on public.campaign_visual_assets to service_role;
grant select,insert,update on public.campaign_key_visual_concepts to service_role;
grant select,insert,update on public.campaign_key_visual_runs to service_role;
grant select,insert on public.campaign_key_visual_evaluations,public.campaign_key_visual_selection_events to service_role;

revoke all on function public.create_campaign_key_visual_concept_atomic(uuid,uuid,uuid,text,uuid,text,uuid,integer,text,uuid,uuid,text,jsonb,uuid,text,text,text,text,bigint,integer,integer,text,text,text,text,text,text,text,jsonb,jsonb,text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.create_campaign_key_visual_concept_atomic(uuid,uuid,uuid,text,uuid,text,uuid,integer,text,uuid,uuid,text,jsonb,uuid,text,text,text,text,bigint,integer,integer,text,text,text,text,text,text,text,jsonb,jsonb,text,jsonb,uuid) to service_role;
revoke all on function public.select_campaign_key_visual_for_moodboard_atomic(uuid,uuid,boolean,uuid) from public,anon,authenticated;
grant execute on function public.select_campaign_key_visual_for_moodboard_atomic(uuid,uuid,boolean,uuid) to service_role;
