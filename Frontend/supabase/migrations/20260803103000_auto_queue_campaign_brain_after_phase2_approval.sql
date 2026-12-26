-- Queue a Campaign Brain build as part of the final Phase 02 approval.
-- The campaign-level advisory lock keeps simultaneous approvals idempotent.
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
  v_was_newly_approved boolean := false;
  v_current_document_count integer;
  v_phase_two_approved_count integer;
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

  select count(*)
    into v_current_document_count
    from public.campaign_pilot_documents as document
    join public.campaign_pilot_document_versions as version
      on version.document_id = document.id and version.is_current = true
   where document.campaign_pilot_id = p_campaign_pilot_id
     and document.document_type in (
       'CLIENT_BRIEF', 'RESEARCH_REPORT', 'STRATEGIC_DIAGNOSIS',
       'CAMPAIGN_STRATEGY', 'MEDIA_PLAN'
     );

  if v_current_document_count <> 5 then
    raise exception using errcode = 'P0001', message = 'Complete the three Campaign Reference Documents before approving Phase 02.';
  end if;

  v_was_newly_approved := v_status <> 'APPROVED';
  if v_was_newly_approved then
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

  if v_was_newly_approved then
    select count(*)
      into v_phase_two_approved_count
      from public.campaign_pilot_documents as document
      join public.campaign_pilot_document_versions as version
        on version.document_id = document.id and version.is_current = true
     where document.campaign_pilot_id = p_campaign_pilot_id
       and document.document_type in ('CAMPAIGN_STRATEGY', 'MEDIA_PLAN')
       and version.review_status = 'APPROVED';

    if v_phase_two_approved_count = 2 then
      perform public.request_campaign_pilot_brain_build_atomic(
        p_campaign_pilot_id,
        p_actor_id
      );
    end if;
  end if;

  update public.campaign_pilots set updated_at = now()
   where id = p_campaign_pilot_id;

  return query select v_version_id, 'APPROVED'::text, not v_was_newly_approved;
end;
$$;

revoke all on function public.approve_campaign_pilot_document_atomic(uuid, text, uuid)
from public, anon, authenticated, authenticator, service_role;
grant execute on function public.approve_campaign_pilot_document_atomic(uuid, text, uuid)
to service_role;
notify pgrst, 'reload schema';

-- Keep the published Brain available while a replacement Phase 02 document is
-- still a draft. The next completed build becomes the new published Brain.
create or replace function public.prevent_campaign_brain_stale_during_phase_two_review()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if new.status = 'STALE' and old.status = 'READY' and exists (
    select 1
      from public.campaign_pilot_documents as document
      join public.campaign_pilot_document_versions as version
        on version.document_id = document.id and version.is_current = true
     where document.campaign_pilot_id = new.campaign_pilot_id
       and document.document_type in ('CAMPAIGN_STRATEGY', 'MEDIA_PLAN')
       and version.review_status = 'DRAFT'
  ) then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists campaign_brain_keep_published_during_review
  on public.campaign_pilot_brain_builds;
create trigger campaign_brain_keep_published_during_review
before update of status on public.campaign_pilot_brain_builds
for each row execute function public.prevent_campaign_brain_stale_during_phase_two_review();
