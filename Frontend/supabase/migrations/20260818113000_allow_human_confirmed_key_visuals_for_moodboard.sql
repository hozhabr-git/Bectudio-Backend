-- The evaluator advises the human reviewer. A selected Key Visual remains a
-- valid Moodboard input after its human selection, even when its evaluation is
-- incomplete or identifies issues. The Moodboard's own completed evaluation
-- and explicit human confirmation remain required for Proposal readiness.

create or replace function public.mark_campaign_key_visual_moodboard_ready_for_proposal_atomic(
  p_campaign_pilot_id uuid,p_moodboard_id uuid,p_actor_id uuid
) returns uuid language plpgsql security invoker set search_path=pg_catalog,public as $$
declare v_board public.campaign_key_visual_moodboards%rowtype; v_current_selected uuid[]; v_brain record;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_campaign_pilot_id::text,0));
  select * into v_board from public.campaign_key_visual_moodboards where id=p_moodboard_id and campaign_pilot_id=p_campaign_pilot_id for update;
  if not found or v_board.status<>'DRAFT' then raise exception using errcode='23514',message='A current draft Moodboard is required.'; end if;
  if v_board.evaluation_state not in ('ALIGNED','NEEDS_ATTENTION') then raise exception using errcode='23514',message='Check Moodboard alignment before approving it for Proposal.'; end if;
  if not exists(select 1 from public.users_profile where id=p_actor_id) then raise exception using errcode='P0002',message='Moodboard approval actor not found.'; end if;
  if not exists(select 1 from public.campaign_creative_foundation_snapshots where id=v_board.foundation_snapshot_id and status='READY' and snapshot_hash=v_board.foundation_snapshot_hash)
    or not exists(select 1 from public.campaign_art_directions where id=v_board.art_direction_id and status='READY_FOR_KEY_VISUALS' and content_hash=v_board.art_direction_content_hash)
  then raise exception using errcode='23514',message='The Moodboard dependencies are out of date.'; end if;
  select * into v_brain from public.get_current_applicable_campaign_brain_build(p_campaign_pilot_id);
  if not found or v_brain.brain_build_id is distinct from v_board.brain_build_id or v_brain.vector_store_id is distinct from v_board.campaign_vector_store_id
  then raise exception using errcode='23514',message='Campaign Knowledge changed after this Moodboard was created.'; end if;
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
  then raise exception using errcode='23514',message='The selected Key Visual set or current Moodboard composite changed. Rebuild the Moodboard before approving it.'; end if;
  update public.campaign_key_visual_moodboards set status='READY_FOR_PROPOSAL',ready_by=p_actor_id,ready_at=now(),updated_at=now() where id=v_board.id;
  return v_board.id;
end;
$$;

revoke all on function public.mark_campaign_key_visual_moodboard_ready_for_proposal_atomic(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.mark_campaign_key_visual_moodboard_ready_for_proposal_atomic(uuid,uuid,uuid) to service_role;
