-- Qualify the review-event column so it cannot collide with the RPC output name.
create or replace function public.approve_campaign_pilot_document_atomic(
  p_campaign_pilot_id uuid,
  p_document_type text,
  p_actor_id uuid
)
returns table (
  document_version_id uuid,
  review_status text,
  reused_existing_approval boolean
)
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_version_id uuid;
  v_status text;
begin
  if p_campaign_pilot_id is null or p_actor_id is null
     or p_document_type not in ('CAMPAIGN_STRATEGY', 'MEDIA_PLAN') then
    raise exception using errcode = '22023', message = 'Document approval could not be verified.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_campaign_pilot_id::text, 0));
  perform 1 from public.campaign_pilots where id = p_campaign_pilot_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Campaign not found.';
  end if;
  if not exists (select 1 from public.users_profile where id = p_actor_id) then
    raise exception using errcode = 'P0002', message = 'Document approver not found.';
  end if;

  select version.id, version.review_status
    into v_version_id, v_status
    from public.campaign_pilot_documents as document
    join public.campaign_pilot_document_versions as version
      on version.document_id = document.id and version.is_current = true
   where document.campaign_pilot_id = p_campaign_pilot_id
     and document.document_type = p_document_type
   for update of document, version;

  if v_version_id is null then
    raise exception using errcode = 'P0001', message = 'The current document version is required.';
  end if;

  if v_status <> 'APPROVED' then
    update public.campaign_pilot_document_versions
       set review_status = 'APPROVED'
     where id = v_version_id;
  end if;

  insert into public.campaign_pilot_document_review_events (
    document_version_id, event_type, actor_id, note
  )
  select v_version_id, 'APPROVED', p_actor_id, null
   where not exists (
     select 1
       from public.campaign_pilot_document_review_events as review_event
      where review_event.document_version_id = v_version_id
        and review_event.event_type = 'APPROVED'
   );

  update public.campaign_pilots set updated_at = now()
   where id = p_campaign_pilot_id;

  return query select v_version_id, 'APPROVED'::text, v_status = 'APPROVED';
end;
$$;

revoke all on function public.approve_campaign_pilot_document_atomic(uuid, text, uuid)
from public, anon, authenticated, authenticator, service_role;
grant execute on function public.approve_campaign_pilot_document_atomic(uuid, text, uuid)
to service_role;
notify pgrst, 'reload schema';
