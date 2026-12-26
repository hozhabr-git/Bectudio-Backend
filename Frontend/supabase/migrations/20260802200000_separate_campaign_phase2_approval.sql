-- Separate Phase 2 approvals from the Campaign Brain build request.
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
     select 1 from public.campaign_pilot_document_review_events
      where document_version_id = v_version_id and event_type = 'APPROVED'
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

create or replace function public.request_campaign_pilot_brain_build_atomic(
  p_campaign_pilot_id uuid,
  p_actor_id uuid
)
returns table (
  brain_build_id uuid,
  build_number integer,
  build_status text,
  reused_existing_build boolean
)
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_document_types constant text[] := array[
    'CLIENT_BRIEF', 'RESEARCH_REPORT', 'STRATEGIC_DIAGNOSIS',
    'CAMPAIGN_STRATEGY', 'MEDIA_PLAN'
  ];
  v_current_document_types text[];
  v_current_version_ids uuid[];
  v_current_count integer;
  v_existing_build_id uuid;
  v_existing_build_number integer;
  v_build_id uuid;
  v_next_build_number integer;
  v_inserted_input_count integer;
begin
  if p_campaign_pilot_id is null or p_actor_id is null then
    raise exception using errcode = '22023', message = 'Campaign Brain build request metadata is incomplete.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_campaign_pilot_id::text, 0));
  perform 1 from public.campaign_pilots where id = p_campaign_pilot_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Campaign not found.';
  end if;
  if not exists (select 1 from public.users_profile where id = p_actor_id) then
    raise exception using errcode = 'P0002', message = 'Campaign build requester not found.';
  end if;

  perform 1
    from public.campaign_pilot_documents as document
    join public.campaign_pilot_document_versions as version
      on version.document_id = document.id and version.is_current = true
   where document.campaign_pilot_id = p_campaign_pilot_id
     and document.document_type = any(v_document_types)
   for update of document, version;

  select count(*),
    array_agg(document.document_type order by array_position(v_document_types, document.document_type)),
    array_agg(version.id order by array_position(v_document_types, document.document_type))
    into v_current_count, v_current_document_types, v_current_version_ids
    from public.campaign_pilot_documents as document
    join public.campaign_pilot_document_versions as version
      on version.document_id = document.id and version.is_current = true
   where document.campaign_pilot_id = p_campaign_pilot_id
     and document.document_type = any(v_document_types);

  if v_current_count <> 5 or v_current_document_types is distinct from v_document_types then
    raise exception using errcode = 'P0001', message = 'All five current Campaign documents are required.';
  end if;

  if exists (
    select 1
      from public.campaign_pilot_document_versions as version
      join public.campaign_pilot_documents as document on document.id = version.document_id
     where version.id = any(v_current_version_ids)
       and document.document_type in ('CAMPAIGN_STRATEGY', 'MEDIA_PLAN')
       and version.review_status <> 'APPROVED'
  ) then
    raise exception using errcode = 'P0001', message = 'Approve Campaign Strategy and Media Plan before building the Campaign Brain.';
  end if;

  select build.id, build.build_number into v_existing_build_id, v_existing_build_number
    from public.campaign_pilot_brain_builds as build
   where build.campaign_pilot_id = p_campaign_pilot_id
     and build.status in ('PENDING', 'BUILDING')
     and (select array_agg(input.document_version_id order by array_position(v_document_types, input.document_type))
            from public.campaign_pilot_brain_build_inputs as input
           where input.brain_build_id = build.id) = v_current_version_ids
   order by build.build_number desc limit 1 for update;

  if v_existing_build_id is not null then
    return query select v_existing_build_id, v_existing_build_number, 'PENDING'::text, true;
    return;
  end if;

  if exists (
    select 1 from public.campaign_pilot_brain_builds
     where campaign_pilot_id = p_campaign_pilot_id and status in ('PENDING', 'BUILDING')
  ) then
    raise exception using errcode = '40001', message = 'A Campaign Brain build is already active.';
  end if;

  select coalesce(max(build_number), 0) + 1 into v_next_build_number
    from public.campaign_pilot_brain_builds where campaign_pilot_id = p_campaign_pilot_id;

  insert into public.campaign_pilot_brain_builds (campaign_pilot_id, build_number, status, started_by)
  values (p_campaign_pilot_id, v_next_build_number, 'PENDING', p_actor_id)
  returning id into v_build_id;

  insert into public.campaign_pilot_brain_build_inputs
    (brain_build_id, document_version_id, document_type, file_id, ingestion_status)
  select v_build_id, version.id, document.document_type, version.file_id, 'PENDING'
    from public.campaign_pilot_documents as document
    join public.campaign_pilot_document_versions as version
      on version.document_id = document.id and version.id = any(v_current_version_ids)
   where document.campaign_pilot_id = p_campaign_pilot_id
   order by array_position(v_document_types, document.document_type);

  get diagnostics v_inserted_input_count = row_count;
  if v_inserted_input_count <> 5 then
    raise exception using errcode = 'P0001', message = 'Campaign Brain build inputs could not be snapshotted.';
  end if;

  update public.campaign_pilots set updated_at = now() where id = p_campaign_pilot_id;
  return query select v_build_id, v_next_build_number, 'PENDING'::text, false;
end;
$$;

revoke all on function public.request_campaign_pilot_brain_build_atomic(uuid, uuid)
from public, anon, authenticated, authenticator, service_role;
grant execute on function public.request_campaign_pilot_brain_build_atomic(uuid, uuid)
to service_role;
notify pgrst, 'reload schema';
