-- The Media Plan determines which execution departments participate in a
-- campaign. The selection is frozen on the exact approved document version.

update public.campaign_creative_asset_types
   set is_active = false,
       updated_at = now()
 where key in ('STRATEGY', 'THINK_TANK')
   and is_active = true;

create table public.campaign_media_plan_execution_tracks (
  campaign_pilot_id uuid not null references public.campaign_pilots(id) on delete cascade,
  document_version_id uuid not null references public.campaign_pilot_document_versions(id) on delete cascade,
  asset_type_key text not null references public.campaign_creative_asset_types(key),
  is_selected boolean not null,
  locked_at timestamptz,
  selected_by uuid references public.users_profile(id),
  locked_by uuid references public.users_profile(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (campaign_pilot_id, document_version_id, asset_type_key),
  check ((locked_at is null and locked_by is null) or (locked_at is not null and locked_by is not null))
);

create index campaign_media_plan_execution_tracks_lookup_idx
  on public.campaign_media_plan_execution_tracks (campaign_pilot_id, document_version_id);

alter table public.campaign_media_plan_execution_tracks enable row level security;
alter table public.campaign_media_plan_execution_tracks force row level security;
revoke all on table public.campaign_media_plan_execution_tracks
  from public, anon, authenticated, authenticator, service_role;
grant select, insert, update on table public.campaign_media_plan_execution_tracks to service_role;

-- Existing approved Media Plans retain every still-active department, as
-- though the default "all selected" state had been approved at that time.
insert into public.campaign_media_plan_execution_tracks (
  campaign_pilot_id, document_version_id, asset_type_key, is_selected,
  locked_at, selected_by, locked_by
)
select document.campaign_pilot_id,
       version.id,
       asset_type.key,
       true,
       coalesce(approved_event.created_at, version.created_at),
       coalesce(approved_event.actor_id, version.uploaded_by),
       coalesce(approved_event.actor_id, version.uploaded_by)
  from public.campaign_pilot_documents as document
  join public.campaign_pilot_document_versions as version
    on version.document_id = document.id
  cross join public.campaign_creative_asset_types as asset_type
  left join lateral (
    select event.actor_id, event.created_at
      from public.campaign_pilot_document_review_events as event
     where event.document_version_id = version.id
       and event.event_type = 'APPROVED'
     order by event.created_at asc
     limit 1
  ) as approved_event on true
 where document.document_type = 'MEDIA_PLAN'
   and version.review_status = 'APPROVED'
   and asset_type.is_active = true
on conflict (campaign_pilot_id, document_version_id, asset_type_key) do nothing;

drop function if exists public.approve_campaign_pilot_document_atomic(uuid, text, uuid);

create function public.approve_campaign_pilot_document_atomic(
  p_campaign_pilot_id uuid,
  p_document_type text,
  p_actor_id uuid,
  p_execution_track_keys text[] default null
)
returns table (document_version_id uuid, review_status text, reused_existing_approval boolean)
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_version_id uuid;
  v_status text;
  v_was_newly_approved boolean := false;
  v_current_document_count integer;
  v_phase_two_approved_count integer;
  v_active_track_keys text[];
  v_requested_track_keys text[];
begin
  if p_campaign_pilot_id is null or p_actor_id is null
     or p_document_type not in ('CAMPAIGN_STRATEGY', 'MEDIA_PLAN') then
    raise exception using errcode = '22023', message = 'Document approval could not be verified.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_campaign_pilot_id::text, 0));
  perform 1 from public.campaign_pilots where id = p_campaign_pilot_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Campaign not found.'; end if;
  if not exists (select 1 from public.users_profile where id = p_actor_id) then
    raise exception using errcode = 'P0002', message = 'Document approver not found.';
  end if;

  select version.id, version.review_status into v_version_id, v_status
    from public.campaign_pilot_documents as document
    join public.campaign_pilot_document_versions as version
      on version.document_id = document.id and version.is_current = true
   where document.campaign_pilot_id = p_campaign_pilot_id
     and document.document_type = p_document_type
   for update of document, version;
  if v_version_id is null then raise exception using errcode = 'P0001', message = 'The current document version is required.'; end if;

  select count(*) into v_current_document_count from public.campaign_pilot_documents as document
    join public.campaign_pilot_document_versions as version on version.document_id = document.id and version.is_current = true
   where document.campaign_pilot_id = p_campaign_pilot_id
     and document.document_type in ('CLIENT_BRIEF', 'RESEARCH_REPORT', 'STRATEGIC_DIAGNOSIS', 'CAMPAIGN_STRATEGY', 'MEDIA_PLAN');
  if v_current_document_count <> 5 then
    raise exception using errcode = 'P0001', message = 'Complete the three Campaign Reference Documents before approving Phase 02.';
  end if;

  if p_document_type = 'MEDIA_PLAN' then
    select coalesce(array_agg(key order by sort_order), array[]::text[])
      into v_active_track_keys
      from public.campaign_creative_asset_types
     where is_active = true;
    v_requested_track_keys := coalesce(
      (select array_agg(distinct key order by key)
         from unnest(coalesce(p_execution_track_keys, v_active_track_keys)) as requested(key)
        where key is not null and btrim(key) <> ''),
      array[]::text[]
    );
    if cardinality(v_requested_track_keys) = 0 then
      raise exception using errcode = 'P0001', message = 'Select at least one execution department before approving the Media Plan.';
    end if;
    if exists (
      select 1 from unnest(v_requested_track_keys) as requested(key)
       where not (requested.key = any(v_active_track_keys))
    ) then
      raise exception using errcode = '22023', message = 'The Media Plan contains an unavailable execution department.';
    end if;

    if v_status = 'APPROVED' and exists (
      select 1 from public.campaign_media_plan_execution_tracks
       where campaign_pilot_id = p_campaign_pilot_id
         and document_version_id = v_version_id
         and locked_at is not null
    ) then
      if exists (
        select 1
          from public.campaign_media_plan_execution_tracks
         where campaign_pilot_id = p_campaign_pilot_id
           and document_version_id = v_version_id
           and (is_selected <> (asset_type_key = any(v_requested_track_keys)))
      ) then
        raise exception using errcode = 'P0001', message = 'Approved Media Plan execution departments are locked.';
      end if;
    else
      insert into public.campaign_media_plan_execution_tracks (
        campaign_pilot_id, document_version_id, asset_type_key, is_selected,
        selected_by, locked_by, locked_at, updated_at
      )
      select p_campaign_pilot_id, v_version_id, asset_type.key,
             asset_type.key = any(v_requested_track_keys),
             p_actor_id, p_actor_id, now(), now()
        from public.campaign_creative_asset_types as asset_type
       where asset_type.is_active = true
      on conflict (campaign_pilot_id, document_version_id, asset_type_key)
      do update set
        is_selected = excluded.is_selected,
        selected_by = excluded.selected_by,
        locked_by = excluded.locked_by,
        locked_at = excluded.locked_at,
        updated_at = excluded.updated_at
      where public.campaign_media_plan_execution_tracks.locked_at is null;
    end if;
  end if;

  v_was_newly_approved := v_status <> 'APPROVED';
  if v_was_newly_approved then
    update public.campaign_pilot_document_versions set review_status = 'APPROVED' where id = v_version_id;
  end if;
  insert into public.campaign_pilot_document_review_events (document_version_id, event_type, actor_id, note)
  select v_version_id, 'APPROVED', p_actor_id, null where not exists (
    select 1 from public.campaign_pilot_document_review_events as review_event
    where review_event.document_version_id = v_version_id and review_event.event_type = 'APPROVED'
  );
  select count(*) into v_phase_two_approved_count from public.campaign_pilot_documents as document
    join public.campaign_pilot_document_versions as version on version.document_id = document.id and version.is_current = true
   where document.campaign_pilot_id = p_campaign_pilot_id
     and document.document_type in ('CAMPAIGN_STRATEGY', 'MEDIA_PLAN') and version.review_status = 'APPROVED';
  if v_phase_two_approved_count = 2 then
    perform public.request_campaign_pilot_brain_build_atomic(p_campaign_pilot_id, p_actor_id);
  end if;
  update public.campaign_pilots set updated_at = now() where id = p_campaign_pilot_id;
  return query select v_version_id, 'APPROVED'::text, not v_was_newly_approved;
end;
$$;

revoke all on function public.approve_campaign_pilot_document_atomic(uuid, text, uuid, text[])
  from public, anon, authenticated, authenticator, service_role;
grant execute on function public.approve_campaign_pilot_document_atomic(uuid, text, uuid, text[])
  to service_role;

notify pgrst, 'reload schema';
