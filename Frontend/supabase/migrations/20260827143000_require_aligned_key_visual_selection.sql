-- A Key Visual cannot enter the Moodboard unless its latest pixel-level
-- evaluation is fully aligned. Deselection remains available for recovery.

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
  if p_selected and v_candidate.evaluation_state <> 'ALIGNED' then
    raise exception using errcode='23514', message='A fully aligned pixel-level Key Visual evaluation is required before Moodboard selection.';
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

