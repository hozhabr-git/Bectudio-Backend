-- Phase C: immutable, versioned Key Visual Moodboards and human readiness.

create unique index campaign_key_visual_concepts_campaign_identity_key
  on public.campaign_key_visual_concepts (id, campaign_pilot_id);

create table public.campaign_key_visual_moodboards (
  id uuid primary key default gen_random_uuid(),
  campaign_pilot_id uuid not null references public.campaign_pilots(id) on delete cascade,
  brain_build_id uuid not null references public.campaign_pilot_brain_builds(id),
  campaign_vector_store_id text not null,
  foundation_snapshot_id uuid not null references public.campaign_creative_foundation_snapshots(id),
  foundation_snapshot_hash text not null,
  art_direction_id uuid not null references public.campaign_art_directions(id),
  art_direction_version integer not null check (art_direction_version > 0),
  art_direction_content_hash text not null,
  selected_key_visual_concept_ids uuid[] not null,
  selected_key_visual_selection_versions jsonb not null,
  board_chain_id uuid not null,
  parent_moodboard_id uuid references public.campaign_key_visual_moodboards(id),
  version integer not null check (version > 0),
  visual_rationale text not null check (btrim(visual_rationale) <> ''),
  board_manifest jsonb not null,
  manifest_hash text not null,
  provenance jsonb not null,
  rights_status text not null check (rights_status in ('ACCEPTABLE', 'NEEDS_REVIEW')),
  rule_version text not null,
  rule_content_hash text not null,
  provider text not null,
  model text not null,
  prompt_version text not null,
  evaluation_state text not null default 'NOT_EVALUATED'
    check (evaluation_state in ('NOT_EVALUATED','ALIGNED','NEEDS_ATTENTION','INSUFFICIENT_EVIDENCE')),
  status text not null default 'DRAFT' check (status in ('DRAFT','READY_FOR_PROPOSAL','STALE')),
  ready_by uuid references public.users_profile(id),
  ready_at timestamptz,
  stale_at timestamptz,
  stale_reason text,
  created_by uuid not null references public.users_profile(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaign_key_visual_moodboards_chain_version_key unique (board_chain_id, version),
  constraint campaign_key_visual_moodboards_selected_nonempty check (cardinality(selected_key_visual_concept_ids) > 0),
  constraint campaign_key_visual_moodboards_selection_versions_object check (jsonb_typeof(selected_key_visual_selection_versions)='object'),
  constraint campaign_key_visual_moodboards_manifest_object check (jsonb_typeof(board_manifest)='object'),
  constraint campaign_key_visual_moodboards_provenance_object check (jsonb_typeof(provenance)='object'),
  constraint campaign_key_visual_moodboards_ready_state check (
    (status='READY_FOR_PROPOSAL' and ready_by is not null and ready_at is not null)
    or (status<>'READY_FOR_PROPOSAL' and ready_by is null and ready_at is null)
  )
);

create index campaign_key_visual_moodboards_scope_idx
  on public.campaign_key_visual_moodboards (campaign_pilot_id, status, created_at desc);
create index campaign_key_visual_moodboards_selected_gin_idx
  on public.campaign_key_visual_moodboards using gin (selected_key_visual_concept_ids);

create table public.campaign_key_visual_moodboard_items (
  id uuid primary key,
  campaign_pilot_id uuid not null,
  moodboard_id uuid not null references public.campaign_key_visual_moodboards(id) on delete cascade,
  item_chain_id uuid not null,
  parent_item_id uuid references public.campaign_key_visual_moodboard_items(id),
  version integer not null check (version > 0),
  source_kind text not null check (source_kind in ('KEY_VISUAL','GENERATED_IMAGE','UPLOADED_REFERENCE','PALETTE','LIGHTING','TEXTURE','COMPOSITION','STYLING','ENVIRONMENT')),
  source_key_visual_concept_id uuid,
  source_key_visual_concept_version integer,
  asset_id uuid,
  group_key text,
  position integer not null check (position >= 0),
  caption text not null,
  visual_rationale text not null,
  item_manifest jsonb not null,
  created_at timestamptz not null default now(),
  constraint campaign_key_visual_moodboard_items_chain_version_key unique (item_chain_id, version),
  constraint campaign_key_visual_moodboard_items_position_key unique (moodboard_id, position),
  constraint campaign_key_visual_moodboard_items_manifest_object check (jsonb_typeof(item_manifest)='object'),
  constraint campaign_key_visual_moodboard_items_candidate_campaign_fk
    foreign key (source_key_visual_concept_id, campaign_pilot_id)
    references public.campaign_key_visual_concepts(id, campaign_pilot_id),
  constraint campaign_key_visual_moodboard_items_asset_campaign_fk
    foreign key (asset_id, campaign_pilot_id)
    references public.campaign_visual_assets(id, campaign_pilot_id),
  constraint campaign_key_visual_moodboard_items_key_visual_source check (
    source_kind <> 'KEY_VISUAL'
    or (source_key_visual_concept_id is not null and source_key_visual_concept_version is not null and asset_id is not null)
  )
);

create table public.campaign_key_visual_moodboard_runs (
  id uuid primary key default gen_random_uuid(),
  campaign_pilot_id uuid not null references public.campaign_pilots(id) on delete cascade,
  moodboard_id uuid references public.campaign_key_visual_moodboards(id) on delete set null,
  agent_kind text not null check (agent_kind in ('GENERATOR','VISION_EVALUATOR')),
  brain_build_id uuid not null references public.campaign_pilot_brain_builds(id),
  campaign_vector_store_id text not null,
  foundation_snapshot_id uuid not null references public.campaign_creative_foundation_snapshots(id),
  art_direction_id uuid not null references public.campaign_art_directions(id),
  selected_key_visual_concept_ids uuid[] not null,
  rule_version text not null,
  rule_content_hash text not null,
  provider text not null,
  model text not null,
  prompt_version text not null,
  user_intent text,
  evidence_refs jsonb not null default '[]'::jsonb check (jsonb_typeof(evidence_refs)='array'),
  status text not null default 'RUNNING' check (status in ('RUNNING','COMPLETED','FAILED','BLOCKED')),
  sanitized_error text,
  provider_response_id text,
  requested_by uuid not null references public.users_profile(id),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table public.campaign_key_visual_moodboard_evaluations (
  id uuid primary key default gen_random_uuid(),
  moodboard_id uuid not null references public.campaign_key_visual_moodboards(id) on delete cascade,
  moodboard_run_id uuid not null references public.campaign_key_visual_moodboard_runs(id) on delete cascade,
  scope text not null check (scope in ('ITEM','BOARD')),
  moodboard_item_id uuid references public.campaign_key_visual_moodboard_items(id) on delete cascade,
  criterion text not null,
  status text not null check (status in ('ALIGNED','NEEDS_ATTENTION','INSUFFICIENT_EVIDENCE')),
  evidence text,
  impact text not null,
  explanation text not null,
  created_at timestamptz not null default now(),
  constraint campaign_key_visual_moodboard_evaluation_scope check (
    (scope='BOARD' and moodboard_item_id is null) or (scope='ITEM' and moodboard_item_id is not null)
  )
);

create or replace function public.enforce_campaign_key_visual_moodboard_immutability()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
  if new.campaign_pilot_id is distinct from old.campaign_pilot_id
    or new.brain_build_id is distinct from old.brain_build_id
    or new.campaign_vector_store_id is distinct from old.campaign_vector_store_id
    or new.foundation_snapshot_id is distinct from old.foundation_snapshot_id
    or new.foundation_snapshot_hash is distinct from old.foundation_snapshot_hash
    or new.art_direction_id is distinct from old.art_direction_id
    or new.art_direction_version is distinct from old.art_direction_version
    or new.art_direction_content_hash is distinct from old.art_direction_content_hash
    or new.selected_key_visual_concept_ids is distinct from old.selected_key_visual_concept_ids
    or new.selected_key_visual_selection_versions is distinct from old.selected_key_visual_selection_versions
    or new.board_chain_id is distinct from old.board_chain_id
    or new.parent_moodboard_id is distinct from old.parent_moodboard_id
    or new.version is distinct from old.version or new.visual_rationale is distinct from old.visual_rationale
    or new.board_manifest is distinct from old.board_manifest or new.manifest_hash is distinct from old.manifest_hash
    or new.provenance is distinct from old.provenance or new.rights_status is distinct from old.rights_status
    or new.rule_version is distinct from old.rule_version or new.rule_content_hash is distinct from old.rule_content_hash
    or new.provider is distinct from old.provider or new.model is distinct from old.model
    or new.prompt_version is distinct from old.prompt_version or new.created_by is distinct from old.created_by
  then raise exception using errcode='23514', message='Moodboard versions are immutable.';
  end if;
  if old.status='STALE' and new.status<>'STALE' then
    raise exception using errcode='23514', message='A stale Moodboard cannot be restored.';
  end if;
  return new;
end;
$$;
create trigger campaign_key_visual_moodboards_enforce_immutable before update on public.campaign_key_visual_moodboards
for each row execute function public.enforce_campaign_key_visual_moodboard_immutability();

create or replace function public.enforce_campaign_key_visual_moodboard_item_immutability()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
begin raise exception using errcode='23514', message='Moodboard items are immutable.'; end;
$$;
create trigger campaign_key_visual_moodboard_items_immutable before update on public.campaign_key_visual_moodboard_items
for each row execute function public.enforce_campaign_key_visual_moodboard_item_immutability();

create or replace function public.create_campaign_key_visual_moodboard_atomic(
  p_board_id uuid,p_campaign_pilot_id uuid,p_brain_build_id uuid,p_campaign_vector_store_id text,
  p_foundation_snapshot_id uuid,p_foundation_snapshot_hash text,p_art_direction_id uuid,
  p_art_direction_version integer,p_art_direction_content_hash text,p_selected_concept_ids uuid[],
  p_selection_versions jsonb,p_board_chain_id uuid,p_parent_moodboard_id uuid,p_visual_rationale text,
  p_items jsonb,p_board_manifest jsonb,p_provenance jsonb,p_rule_version text,p_rule_content_hash text,
  p_provider text,p_model text,p_prompt_version text,p_created_by uuid
) returns uuid language plpgsql security invoker set search_path=pg_catalog,public as $$
declare
  v_snapshot public.campaign_creative_foundation_snapshots%rowtype; v_art public.campaign_art_directions%rowtype;
  v_brain record; v_current_selected uuid[]; v_version integer; v_item jsonb; v_candidate public.campaign_key_visual_concepts%rowtype;
  v_position integer := 0; v_required_manifest text[] := array['brain_build_id','foundation_snapshot_id','art_direction_id','selected_key_visuals','items','rule_version','provenance','rights'];
begin
  if coalesce(cardinality(p_selected_concept_ids),0)=0 or jsonb_typeof(p_selection_versions)<>'object'
    or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)<>cardinality(p_selected_concept_ids)
    or jsonb_typeof(p_board_manifest)<>'object' or not(p_board_manifest ?& v_required_manifest)
    or jsonb_typeof(p_provenance)<>'object' then
    raise exception using errcode='22023',message='Moodboard input is invalid.';
  end if;
  if p_board_manifest->>'brain_build_id' is distinct from p_brain_build_id::text
    or p_board_manifest->>'foundation_snapshot_id' is distinct from p_foundation_snapshot_id::text
    or p_board_manifest->>'art_direction_id' is distinct from p_art_direction_id::text
    or p_board_manifest->>'rule_version' is distinct from p_rule_version then
    raise exception using errcode='23514',message='Moodboard manifest dependency pins are invalid.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_campaign_pilot_id::text,0));
  select * into v_snapshot from public.campaign_creative_foundation_snapshots where id=p_foundation_snapshot_id and campaign_pilot_id=p_campaign_pilot_id for share;
  if not found or v_snapshot.status<>'READY' or v_snapshot.snapshot_hash is distinct from p_foundation_snapshot_hash or v_snapshot.brain_build_id is distinct from p_brain_build_id then
    raise exception using errcode='23514',message='A current Foundation Snapshot is required.'; end if;
  select * into v_art from public.campaign_art_directions where id=p_art_direction_id and campaign_pilot_id=p_campaign_pilot_id for share;
  if not found or v_art.status<>'READY_FOR_KEY_VISUALS' or v_art.version<>p_art_direction_version
    or v_art.content_hash is distinct from p_art_direction_content_hash or v_art.foundation_snapshot_id is distinct from p_foundation_snapshot_id then
    raise exception using errcode='23514',message='A current READY_FOR_KEY_VISUALS Art Direction is required.'; end if;
  select * into v_brain from public.get_current_applicable_campaign_brain_build(p_campaign_pilot_id);
  if not found or v_brain.brain_build_id is distinct from p_brain_build_id or v_brain.vector_store_id is distinct from p_campaign_vector_store_id then
    raise exception using errcode='23514',message='An applicable Campaign Brain is required.'; end if;
  select coalesce(array_agg(id order by id),array[]::uuid[]) into v_current_selected
    from public.campaign_key_visual_concepts where campaign_pilot_id=p_campaign_pilot_id
      and art_direction_id=p_art_direction_id and foundation_snapshot_id=p_foundation_snapshot_id
      and status='ACTIVE' and selected_for_moodboard and rights_status in ('OWNED','LICENSED','CLEARED','PROVIDER_TERMS');
  if v_current_selected is distinct from (select array_agg(x order by x) from unnest(p_selected_concept_ids) x) then
    raise exception using errcode='23514',message='The exact current human-selected Key Visual set is required.'; end if;
  if p_parent_moodboard_id is null then v_version:=1;
  else select version+1 into v_version from public.campaign_key_visual_moodboards where id=p_parent_moodboard_id and campaign_pilot_id=p_campaign_pilot_id and board_chain_id=p_board_chain_id;
    if not found then raise exception using errcode='23514',message='Moodboard parent chain is invalid.'; end if;
  end if;
  insert into public.campaign_key_visual_moodboards (
    id,campaign_pilot_id,brain_build_id,campaign_vector_store_id,foundation_snapshot_id,foundation_snapshot_hash,
    art_direction_id,art_direction_version,art_direction_content_hash,selected_key_visual_concept_ids,
    selected_key_visual_selection_versions,board_chain_id,parent_moodboard_id,version,visual_rationale,board_manifest,
    manifest_hash,provenance,rights_status,rule_version,rule_content_hash,provider,model,prompt_version,created_by
  ) values (
    p_board_id,p_campaign_pilot_id,p_brain_build_id,p_campaign_vector_store_id,p_foundation_snapshot_id,p_foundation_snapshot_hash,
    p_art_direction_id,p_art_direction_version,p_art_direction_content_hash,v_current_selected,p_selection_versions,
    p_board_chain_id,p_parent_moodboard_id,v_version,btrim(p_visual_rationale),p_board_manifest,
    encode(extensions.digest(pg_catalog.convert_to(p_board_manifest::text,'UTF8'),'sha256'),'hex'),p_provenance,'ACCEPTABLE',
    p_rule_version,p_rule_content_hash,p_provider,p_model,p_prompt_version,p_created_by
  );
  for v_item in select value from jsonb_array_elements(p_items) loop
    select * into v_candidate from public.campaign_key_visual_concepts
      where id=(v_item->>'candidate_id')::uuid and campaign_pilot_id=p_campaign_pilot_id
        and id=any(v_current_selected) and status='ACTIVE' for share;
    if not found or v_candidate.asset_id is distinct from (v_item->>'asset_id')::uuid
      or v_candidate.version is distinct from (v_item->>'candidate_version')::integer
      or (p_selection_versions->>v_candidate.id::text)::integer is distinct from v_candidate.selection_version then
      raise exception using errcode='23514',message='Moodboard item is not pinned to a selected Key Visual version.'; end if;
    insert into public.campaign_key_visual_moodboard_items (
      id,campaign_pilot_id,moodboard_id,item_chain_id,parent_item_id,version,source_kind,
      source_key_visual_concept_id,source_key_visual_concept_version,asset_id,group_key,position,caption,visual_rationale,item_manifest
    ) values (
      (v_item->>'id')::uuid,p_campaign_pilot_id,p_board_id,(v_item->>'item_chain_id')::uuid,null,1,'KEY_VISUAL',
      v_candidate.id,v_candidate.version,v_candidate.asset_id,nullif(v_item->>'group_key',''),v_position,
      coalesce(v_item->>'caption',''),coalesce(v_item->>'visual_rationale',''),v_item->'item_manifest'
    );
    v_position:=v_position+1;
  end loop;
  return p_board_id;
end;
$$;

create or replace function public.mark_campaign_key_visual_moodboard_ready_for_proposal_atomic(
  p_campaign_pilot_id uuid,p_moodboard_id uuid,p_actor_id uuid
) returns uuid language plpgsql security invoker set search_path=pg_catalog,public as $$
declare v_board public.campaign_key_visual_moodboards%rowtype; v_current_selected uuid[]; v_brain record;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_campaign_pilot_id::text,0));
  select * into v_board from public.campaign_key_visual_moodboards where id=p_moodboard_id and campaign_pilot_id=p_campaign_pilot_id for update;
  if not found or v_board.status<>'DRAFT' then raise exception using errcode='23514',message='A current draft Moodboard is required.'; end if;
  if not exists(select 1 from public.users_profile where id=p_actor_id) then raise exception using errcode='P0002',message='Moodboard readiness actor not found.'; end if;
  if not exists(select 1 from public.campaign_creative_foundation_snapshots where id=v_board.foundation_snapshot_id and status='READY' and snapshot_hash=v_board.foundation_snapshot_hash)
    or not exists(select 1 from public.campaign_art_directions where id=v_board.art_direction_id and status='READY_FOR_KEY_VISUALS' and content_hash=v_board.art_direction_content_hash) then
    raise exception using errcode='23514',message='Moodboard dependencies are stale.'; end if;
  select * into v_brain from public.get_current_applicable_campaign_brain_build(p_campaign_pilot_id);
  if not found or v_brain.brain_build_id is distinct from v_board.brain_build_id or v_brain.vector_store_id is distinct from v_board.campaign_vector_store_id then
    raise exception using errcode='23514',message='Moodboard Campaign Brain is no longer applicable.'; end if;
  select coalesce(array_agg(id order by id),array[]::uuid[]) into v_current_selected from public.campaign_key_visual_concepts
    where campaign_pilot_id=p_campaign_pilot_id and art_direction_id=v_board.art_direction_id and status='ACTIVE'
      and selected_for_moodboard and rights_status in ('OWNED','LICENSED','CLEARED','PROVIDER_TERMS');
  if v_current_selected is distinct from v_board.selected_key_visual_concept_ids
    or (select count(*) from public.campaign_key_visual_moodboard_items where moodboard_id=v_board.id) <> cardinality(v_board.selected_key_visual_concept_ids)
    or exists(select 1 from public.campaign_key_visual_moodboard_items i left join public.campaign_visual_assets a on a.id=i.asset_id and a.campaign_pilot_id=i.campaign_pilot_id where i.moodboard_id=v_board.id and a.id is null) then
    raise exception using errcode='23514',message='Moodboard selection, assets, provenance, or rights are no longer valid.'; end if;
  update public.campaign_key_visual_moodboards set status='READY_FOR_PROPOSAL',ready_by=p_actor_id,ready_at=now(),updated_at=now() where id=v_board.id;
  return v_board.id;
end;
$$;

create or replace function public.invalidate_moodboards_for_key_visual_change()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
declare v_current uuid[];
begin
  select coalesce(array_agg(id order by id),array[]::uuid[]) into v_current from public.campaign_key_visual_concepts
    where campaign_pilot_id=new.campaign_pilot_id and status='ACTIVE' and selected_for_moodboard
      and rights_status in ('OWNED','LICENSED','CLEARED','PROVIDER_TERMS');
  update public.campaign_key_visual_moodboards set status='STALE',ready_by=null,ready_at=null,stale_at=now(),
    stale_reason=case when new.status='STALE' then 'SELECTED_KEY_VISUAL_STALE' else 'SELECTED_KEY_VISUAL_SET_CHANGED' end,updated_at=now()
    where campaign_pilot_id=new.campaign_pilot_id and status<>'STALE'
      and (new.status='STALE' and new.id=any(selected_key_visual_concept_ids) or selected_key_visual_concept_ids is distinct from v_current);
  return new;
end;
$$;
create trigger campaign_key_visual_concepts_invalidate_moodboards
after update of status,selected_for_moodboard,selection_version on public.campaign_key_visual_concepts
for each row execute function public.invalidate_moodboards_for_key_visual_change();

alter table public.campaign_key_visual_moodboards enable row level security; alter table public.campaign_key_visual_moodboards force row level security;
alter table public.campaign_key_visual_moodboard_items enable row level security; alter table public.campaign_key_visual_moodboard_items force row level security;
alter table public.campaign_key_visual_moodboard_runs enable row level security; alter table public.campaign_key_visual_moodboard_runs force row level security;
alter table public.campaign_key_visual_moodboard_evaluations enable row level security; alter table public.campaign_key_visual_moodboard_evaluations force row level security;
revoke all privileges on table public.campaign_key_visual_moodboards,public.campaign_key_visual_moodboard_items,
  public.campaign_key_visual_moodboard_runs,public.campaign_key_visual_moodboard_evaluations
  from public,anon,authenticated,authenticator,service_role;
grant select,insert,update on public.campaign_key_visual_moodboards,public.campaign_key_visual_moodboard_runs to service_role;
grant select,insert on public.campaign_key_visual_moodboard_items,public.campaign_key_visual_moodboard_evaluations to service_role;
revoke all on function public.create_campaign_key_visual_moodboard_atomic(uuid,uuid,uuid,text,uuid,text,uuid,integer,text,uuid[],jsonb,uuid,uuid,text,jsonb,jsonb,jsonb,text,text,text,text,text,uuid) from public,anon,authenticated;
grant execute on function public.create_campaign_key_visual_moodboard_atomic(uuid,uuid,uuid,text,uuid,text,uuid,integer,text,uuid[],jsonb,uuid,uuid,text,jsonb,jsonb,jsonb,text,text,text,text,text,uuid) to service_role;
revoke all on function public.mark_campaign_key_visual_moodboard_ready_for_proposal_atomic(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.mark_campaign_key_visual_moodboard_ready_for_proposal_atomic(uuid,uuid,uuid) to service_role;
