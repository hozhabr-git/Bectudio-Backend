-- Persist one generated Image-to-Image contact sheet while retaining the exact
-- human-selected Key Visual set as immutable dependency metadata.

create or replace function public.create_campaign_key_visual_moodboard_composite_atomic(
  p_board_id uuid,
  p_asset_id uuid,
  p_campaign_pilot_id uuid,
  p_brain_build_id uuid,
  p_campaign_vector_store_id text,
  p_foundation_snapshot_id uuid,
  p_foundation_snapshot_hash text,
  p_art_direction_id uuid,
  p_art_direction_version integer,
  p_art_direction_content_hash text,
  p_selected_concept_ids uuid[],
  p_selection_versions jsonb,
  p_board_chain_id uuid,
  p_parent_moodboard_id uuid,
  p_visual_rationale text,
  p_item_id uuid,
  p_item_chain_id uuid,
  p_item_manifest jsonb,
  p_board_manifest jsonb,
  p_asset_bucket_id text,
  p_asset_storage_path text,
  p_asset_sha256 text,
  p_asset_mime_type text,
  p_asset_byte_size bigint,
  p_asset_width integer,
  p_asset_height integer,
  p_provenance jsonb,
  p_rule_version text,
  p_rule_content_hash text,
  p_provider text,
  p_model text,
  p_prompt_version text,
  p_created_by uuid
) returns uuid
language plpgsql
security invoker
set search_path=pg_catalog,public
as $$
declare
  v_snapshot public.campaign_creative_foundation_snapshots%rowtype;
  v_art public.campaign_art_directions%rowtype;
  v_brain record;
  v_current_selected uuid[];
  v_candidate public.campaign_key_visual_concepts%rowtype;
  v_candidate_id uuid;
  v_version integer;
begin
  if coalesce(cardinality(p_selected_concept_ids),0)=0
    or jsonb_typeof(p_selection_versions)<>'object'
    or jsonb_typeof(p_item_manifest)<>'object'
    or jsonb_typeof(p_board_manifest)<>'object'
    or jsonb_typeof(p_provenance)<>'object'
    or not (p_board_manifest ?& array['brain_build_id','foundation_snapshot_id','art_direction_id','selected_key_visuals','items','touchpoints','rule_version','provenance','rights'])
    or p_board_manifest->>'brain_build_id' is distinct from p_brain_build_id::text
    or p_board_manifest->>'foundation_snapshot_id' is distinct from p_foundation_snapshot_id::text
    or p_board_manifest->>'art_direction_id' is distinct from p_art_direction_id::text
    or p_board_manifest->>'rule_version' is distinct from p_rule_version
  then raise exception using errcode='22023',message='Composite Moodboard input is invalid.';
  end if;
  if p_asset_bucket_id<>'agent-images'
    or p_asset_storage_path not like ('campaigns/'||p_campaign_pilot_id::text||'/moodboards/'||p_board_id::text||'/%')
    or p_asset_mime_type<>'image/png' or p_asset_byte_size<=0 or p_asset_byte_size>20971520
    or p_asset_width<=0 or p_asset_height<=0
  then raise exception using errcode='22023',message='Composite Moodboard asset metadata is invalid.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_campaign_pilot_id::text,0));
  select * into v_snapshot from public.campaign_creative_foundation_snapshots
    where id=p_foundation_snapshot_id and campaign_pilot_id=p_campaign_pilot_id for share;
  if not found or v_snapshot.status<>'READY' or v_snapshot.snapshot_hash is distinct from p_foundation_snapshot_hash
    or v_snapshot.brain_build_id is distinct from p_brain_build_id
  then raise exception using errcode='23514',message='A current Foundation Snapshot is required.'; end if;

  select * into v_art from public.campaign_art_directions
    where id=p_art_direction_id and campaign_pilot_id=p_campaign_pilot_id for share;
  if not found or v_art.status<>'READY_FOR_KEY_VISUALS' or v_art.version<>p_art_direction_version
    or v_art.content_hash is distinct from p_art_direction_content_hash
    or v_art.foundation_snapshot_id is distinct from p_foundation_snapshot_id
  then raise exception using errcode='23514',message='A current ready Visual Direction is required.'; end if;

  select * into v_brain from public.get_current_applicable_campaign_brain_build(p_campaign_pilot_id);
  if not found or v_brain.brain_build_id is distinct from p_brain_build_id
    or v_brain.vector_store_id is distinct from p_campaign_vector_store_id
  then raise exception using errcode='23514',message='An applicable Campaign Brain is required.'; end if;

  select coalesce(array_agg(id order by id),array[]::uuid[]) into v_current_selected
    from public.campaign_key_visual_concepts
    where campaign_pilot_id=p_campaign_pilot_id and art_direction_id=p_art_direction_id
      and foundation_snapshot_id=p_foundation_snapshot_id and status='ACTIVE'
      and selected_for_moodboard and rights_status in ('OWNED','LICENSED','CLEARED','PROVIDER_TERMS');
  if v_current_selected is distinct from (select array_agg(x order by x) from unnest(p_selected_concept_ids) x)
  then raise exception using errcode='23514',message='The exact current human-selected Key Visual set is required.'; end if;
  foreach v_candidate_id in array v_current_selected loop
    select * into v_candidate from public.campaign_key_visual_concepts
      where id=v_candidate_id and campaign_pilot_id=p_campaign_pilot_id for share;
    if (p_selection_versions->>v_candidate.id::text)::integer is distinct from v_candidate.selection_version
    then raise exception using errcode='23514',message='A selected Key Visual version changed.'; end if;
  end loop;

  if p_parent_moodboard_id is null then v_version:=1;
  else
    select version+1 into v_version from public.campaign_key_visual_moodboards
      where id=p_parent_moodboard_id and campaign_pilot_id=p_campaign_pilot_id and board_chain_id=p_board_chain_id;
    if not found then raise exception using errcode='23514',message='Moodboard parent chain is invalid.'; end if;
  end if;

  insert into public.campaign_visual_assets(
    id,campaign_pilot_id,bucket_id,storage_path,sha256,mime_type,byte_size,width,height,provenance,rights_status,created_by
  ) values (
    p_asset_id,p_campaign_pilot_id,p_asset_bucket_id,p_asset_storage_path,p_asset_sha256,p_asset_mime_type,
    p_asset_byte_size,p_asset_width,p_asset_height,p_provenance,'PROVIDER_TERMS',p_created_by
  );

  insert into public.campaign_key_visual_moodboards(
    id,campaign_pilot_id,brain_build_id,campaign_vector_store_id,foundation_snapshot_id,foundation_snapshot_hash,
    art_direction_id,art_direction_version,art_direction_content_hash,selected_key_visual_concept_ids,
    selected_key_visual_selection_versions,board_chain_id,parent_moodboard_id,version,visual_rationale,board_manifest,
    manifest_hash,provenance,rights_status,rule_version,rule_content_hash,provider,model,prompt_version,created_by
  ) values (
    p_board_id,p_campaign_pilot_id,p_brain_build_id,p_campaign_vector_store_id,p_foundation_snapshot_id,p_foundation_snapshot_hash,
    p_art_direction_id,p_art_direction_version,p_art_direction_content_hash,v_current_selected,p_selection_versions,
    p_board_chain_id,p_parent_moodboard_id,v_version,btrim(p_visual_rationale),p_board_manifest,
    encode(extensions.digest(pg_catalog.convert_to(p_board_manifest::text,'UTF8'),'sha256'),'hex'),p_provenance,
    'ACCEPTABLE',p_rule_version,p_rule_content_hash,p_provider,p_model,p_prompt_version,p_created_by
  );

  insert into public.campaign_key_visual_moodboard_items(
    id,campaign_pilot_id,moodboard_id,item_chain_id,parent_item_id,version,source_kind,
    source_key_visual_concept_id,source_key_visual_concept_version,asset_id,group_key,position,caption,visual_rationale,item_manifest
  ) values (
    p_item_id,p_campaign_pilot_id,p_board_id,p_item_chain_id,null,1,'GENERATED_IMAGE',null,null,p_asset_id,
    'TOUCHPOINT_COMPOSITE',0,'Campaign Key Visual touchpoint moodboard',btrim(p_visual_rationale),p_item_manifest
  );
  return p_board_id;
end;
$$;

revoke all on function public.create_campaign_key_visual_moodboard_composite_atomic(
  uuid,uuid,uuid,uuid,text,uuid,text,uuid,integer,text,uuid[],jsonb,uuid,uuid,text,uuid,uuid,jsonb,jsonb,
  text,text,text,text,bigint,integer,integer,jsonb,text,text,text,text,text,uuid
) from public,anon,authenticated;
grant execute on function public.create_campaign_key_visual_moodboard_composite_atomic(
  uuid,uuid,uuid,uuid,text,uuid,text,uuid,integer,text,uuid[],jsonb,uuid,uuid,text,uuid,uuid,jsonb,jsonb,
  text,text,text,text,bigint,integer,integer,jsonb,text,text,text,text,text,uuid
) to service_role;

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
    or not exists(select 1 from public.campaign_art_directions where id=v_board.art_direction_id and status='READY_FOR_KEY_VISUALS' and content_hash=v_board.art_direction_content_hash)
  then raise exception using errcode='23514',message='Moodboard dependencies are stale.'; end if;
  select * into v_brain from public.get_current_applicable_campaign_brain_build(p_campaign_pilot_id);
  if not found or v_brain.brain_build_id is distinct from v_board.brain_build_id or v_brain.vector_store_id is distinct from v_board.campaign_vector_store_id
  then raise exception using errcode='23514',message='Moodboard Campaign Brain is no longer applicable.'; end if;
  select coalesce(array_agg(id order by id),array[]::uuid[]) into v_current_selected from public.campaign_key_visual_concepts
    where campaign_pilot_id=p_campaign_pilot_id and art_direction_id=v_board.art_direction_id and status='ACTIVE'
      and selected_for_moodboard and rights_status in ('OWNED','LICENSED','CLEARED','PROVIDER_TERMS');
  if v_current_selected is distinct from v_board.selected_key_visual_concept_ids
    or not exists(
      select 1 from public.campaign_key_visual_moodboard_items i
      join public.campaign_visual_assets a on a.id=i.asset_id and a.campaign_pilot_id=i.campaign_pilot_id
      where i.moodboard_id=v_board.id
      group by i.moodboard_id
      having count(*)=1 and bool_and(i.source_kind='GENERATED_IMAGE')
    )
  then raise exception using errcode='23514',message='Moodboard selection, composite asset, provenance, or rights are no longer valid.'; end if;
  update public.campaign_key_visual_moodboards set status='READY_FOR_PROPOSAL',ready_by=p_actor_id,ready_at=now(),updated_at=now() where id=v_board.id;
  return v_board.id;
end;
$$;
