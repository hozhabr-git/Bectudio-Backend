-- Append one immutable Campaign document version and switch the logical
-- document's current pointer in a single transaction. Storage upload happens
-- before this RPC; a failed transaction is compensated by the server-side
-- storage cleanup path.
create or replace function public.attach_campaign_pilot_document_version_atomic(
  p_campaign_pilot_id uuid,
  p_document_id uuid,
  p_expected_current_version_id uuid,
  p_uploaded_by uuid,
  p_file_id uuid,
  p_version_id uuid,
  p_storage_path text,
  p_original_name text,
  p_mime_type text,
  p_size_bytes bigint
)
returns table (
  document_version_id uuid,
  file_id uuid,
  version_number integer,
  review_status text,
  replaced_document_version_id uuid,
  stale_brain_build_id uuid
)
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_brand_id uuid;
  v_document_type text;
  v_next_version integer;
  v_review_status text;
  v_replaced_version_id uuid;
  v_stale_brain_build_id uuid;
  v_now timestamptz := now();
begin
  if p_campaign_pilot_id is null
     or p_document_id is null
     or p_uploaded_by is null
     or p_file_id is null
     or p_version_id is null then
    raise exception using
      errcode = '22023',
      message = 'Campaign document upload metadata is incomplete.';
  end if;

  -- Serialize source changes for one Campaign. Future Brain-build operations
  -- can share this lock before snapshotting their document inputs.
  perform pg_advisory_xact_lock(
    hashtextextended(p_campaign_pilot_id::text, 0)
  );

  select campaign.brand_id, document.document_type
    into v_brand_id, v_document_type
    from public.campaign_pilots as campaign
    join public.campaign_pilot_documents as document
      on document.campaign_pilot_id = campaign.id
   where campaign.id = p_campaign_pilot_id
     and document.id = p_document_id
   for update of campaign, document;

  if not found then
    raise exception using
      errcode = 'P0002',
      message = 'Campaign document not found.';
  end if;

  if nullif(btrim(p_storage_path), '') is null
     or p_storage_path not like
       v_brand_id::text || '/' || p_file_id::text || '/%'
     or position('..' in p_storage_path) > 0
     or position(E'\\' in p_storage_path) > 0
     or nullif(btrim(p_original_name), '') is null
     or lower(btrim(p_original_name)) not like '%.pdf'
     or p_mime_type is distinct from 'application/pdf'
     or p_size_bytes is null
     or p_size_bytes < 1
     or p_size_bytes > 10485760 then
    raise exception using
      errcode = '22023',
      message = 'Campaign document PDF metadata is invalid.';
  end if;

  if not exists (
    select 1
      from public.users_profile
     where id = p_uploaded_by
  ) then
    raise exception using
      errcode = 'P0002',
      message = 'Campaign document uploader not found.';
  end if;

  if v_document_type in (
    'CLIENT_BRIEF',
    'RESEARCH_REPORT',
    'STRATEGIC_DIAGNOSIS'
  ) then
    v_review_status := 'NOT_REQUIRED';
  elsif v_document_type in ('CAMPAIGN_STRATEGY', 'MEDIA_PLAN') then
    v_review_status := 'DRAFT';
  else
    raise exception using
      errcode = '22023',
      message = 'Campaign document type is invalid.';
  end if;

  select version.id
    into v_replaced_version_id
    from public.campaign_pilot_document_versions as version
   where version.document_id = p_document_id
     and version.is_current = true
   for update;

  -- Fail closed if another upload became current after the server loaded the
  -- document page. The browser never supplies this expected version ID.
  if v_replaced_version_id is distinct from
     p_expected_current_version_id then
    raise exception using
      errcode = '40001',
      message = 'Campaign document changed before this upload completed.';
  end if;

  select coalesce(max(version.version_number), 0) + 1
    into v_next_version
    from public.campaign_pilot_document_versions as version
   where version.document_id = p_document_id;

  insert into public.files (
    id,
    brand_id,
    storage_path,
    original_name,
    mime_type,
    size_bytes,
    visibility,
    status,
    uploaded_by
  )
  values (
    p_file_id,
    v_brand_id,
    p_storage_path,
    btrim(p_original_name),
    p_mime_type,
    p_size_bytes,
    'OWNER_ONLY',
    'UPLOADED',
    p_uploaded_by
  );

  if v_replaced_version_id is not null then
    update public.campaign_pilot_document_versions
       set is_current = false
     where id = v_replaced_version_id;
  end if;

  insert into public.campaign_pilot_document_versions (
    id,
    document_id,
    file_id,
    version_number,
    is_current,
    review_status,
    uploaded_by
  )
  values (
    p_version_id,
    p_document_id,
    p_file_id,
    v_next_version,
    true,
    v_review_status,
    p_uploaded_by
  );

  update public.campaign_pilot_documents
     set updated_at = v_now
   where id = p_document_id;

  update public.campaign_pilots
     set updated_at = v_now
   where id = p_campaign_pilot_id;

  select build.id
    into v_stale_brain_build_id
    from public.campaign_pilot_brain_builds as build
   where build.campaign_pilot_id = p_campaign_pilot_id
     and build.status = 'READY'
   order by build.build_number desc
   limit 1
   for update;

  if v_stale_brain_build_id is not null then
    update public.campaign_pilot_brain_builds
       set status = 'STALE',
           updated_at = v_now
     where id = v_stale_brain_build_id;
  end if;

  return query
  select
    p_version_id,
    p_file_id,
    v_next_version,
    v_review_status,
    v_replaced_version_id,
    v_stale_brain_build_id;
end;
$$;

comment on function public.attach_campaign_pilot_document_version_atomic(
  uuid,
  uuid,
  uuid,
  uuid,
  uuid,
  uuid,
  text,
  text,
  text,
  bigint
) is
  'Appends an immutable Campaign document version, switches current, and marks the latest READY Campaign Brain stale.';

revoke all on function
  public.attach_campaign_pilot_document_version_atomic(
    uuid,
    uuid,
    uuid,
    uuid,
    uuid,
    uuid,
    text,
    text,
    text,
    bigint
  )
from public, anon, authenticated, authenticator, service_role;

grant execute on function
  public.attach_campaign_pilot_document_version_atomic(
    uuid,
    uuid,
    uuid,
    uuid,
    uuid,
    uuid,
    text,
    text,
    text,
    bigint
  )
to service_role;

notify pgrst, 'reload schema';
