-- A Brain Build input is an immutable Campaign-local snapshot. Enforce that
-- invariant at the database boundary so no caller can create a cross-Campaign
-- snapshot before the worker creates an OpenAI Vector Store.
create or replace function public.enforce_campaign_pilot_brain_build_input_isolation()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_campaign_pilot_id uuid;
begin
  select build.campaign_pilot_id
    into v_campaign_pilot_id
    from public.campaign_pilot_brain_builds as build
   where build.id = new.brain_build_id;

  if v_campaign_pilot_id is null or not exists (
    select 1
      from public.campaign_pilot_document_versions as version
      join public.campaign_pilot_documents as document on document.id = version.document_id
     where version.id = new.document_version_id
       and version.file_id = new.file_id
       and document.document_type = new.document_type
       and document.campaign_pilot_id = v_campaign_pilot_id
  ) then
    raise exception using
      errcode = 'P0001',
      message = 'Campaign Brain source isolation violation.';
  end if;

  return new;
end;
$$;

drop trigger if exists campaign_pilot_brain_build_input_isolation
  on public.campaign_pilot_brain_build_inputs;
create trigger campaign_pilot_brain_build_input_isolation
before insert or update of brain_build_id, document_version_id, document_type, file_id
on public.campaign_pilot_brain_build_inputs
for each row execute function public.enforce_campaign_pilot_brain_build_input_isolation();

-- Archiving preserves unsafe creative output for audit while preventing it
-- from being reused after Campaign Knowledge is repaired.
alter table public.campaign_creative_messages
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.users_profile(id),
  add column if not exists archived_reason text;

alter table public.campaign_creative_evaluations
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.users_profile(id),
  add column if not exists archived_reason text;

alter table public.campaign_creative_messages
  drop constraint if exists campaign_creative_messages_archive_reason_check;
alter table public.campaign_creative_messages
  add constraint campaign_creative_messages_archive_reason_check
  check (archived_at is null or nullif(btrim(archived_reason), '') is not null);

alter table public.campaign_creative_evaluations
  drop constraint if exists campaign_creative_evaluations_archive_reason_check;
alter table public.campaign_creative_evaluations
  add constraint campaign_creative_evaluations_archive_reason_check
  check (archived_at is null or nullif(btrim(archived_reason), '') is not null);

create index if not exists campaign_creative_messages_active_thread_created_idx
  on public.campaign_creative_messages (thread_id, created_at)
  where archived_at is null;
create index if not exists campaign_creative_evaluations_active_brief_created_idx
  on public.campaign_creative_evaluations (creative_brief_id, section_key, created_at desc)
  where archived_at is null;

-- Archived findings are intentionally ignored by approval: they were created
-- against a superseded Campaign Knowledge snapshot and must not block a new,
-- correctly sourced review cycle.
create or replace function public.approve_campaign_creative_brief_atomic(
  p_campaign_pilot_id uuid,
  p_creative_brief_id uuid,
  p_approved_by uuid,
  p_file_id uuid,
  p_storage_path text,
  p_original_name text,
  p_size_bytes bigint
)
returns uuid
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_brief public.campaign_creative_briefs%rowtype;
  v_required_count integer;
  v_now timestamptz := now();
begin
  perform pg_advisory_xact_lock(hashtextextended(p_creative_brief_id::text, 0));
  select brief.* into v_brief from public.campaign_creative_briefs as brief
   where brief.id = p_creative_brief_id and brief.campaign_pilot_id = p_campaign_pilot_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creative Brief not found.'; end if;
  if v_brief.status <> 'DRAFT' then raise exception using errcode = '23505', message = 'Creative Brief is already approved.'; end if;
  v_required_count := case when v_brief.tone_adaptation_required is true then 9 else 8 end;
  if (select count(*) from public.campaign_creative_brief_sections as section
       where section.creative_brief_id = v_brief.id and btrim(section.content) <> ''
       and (section.section_key <> 'TONE_ADAPTATION' or v_brief.tone_adaptation_required is true)) <> v_required_count then
    raise exception using errcode = '23514', message = 'Complete every required Creative Brief section.';
  end if;
  if exists (select 1 from public.campaign_creative_brief_sections as section
       where section.creative_brief_id = v_brief.id
         and (section.section_key <> 'TONE_ADAPTATION' or v_brief.tone_adaptation_required is true)
         and not exists (select 1 from public.campaign_creative_evaluations as evaluation
           where evaluation.creative_brief_id = v_brief.id and evaluation.section_key = section.section_key
             and evaluation.archived_at is null)) then
    raise exception using errcode = '23514', message = 'Run a full alignment review before approval.';
  end if;
  if exists (select 1 from public.campaign_creative_evaluations as evaluation
       where evaluation.creative_brief_id = v_brief.id and evaluation.archived_at is null
         and evaluation.status <> 'ALIGNED' and evaluation.resolved_at is null) then
    raise exception using errcode = '23514', message = 'Resolve the remaining alignment suggestions before approval.';
  end if;
  insert into public.files (id, brand_id, storage_path, original_name, mime_type, size_bytes, visibility, status, uploaded_by)
  select p_file_id, campaign.brand_id, p_storage_path, p_original_name, 'application/pdf', p_size_bytes,
    'HELIO_INTERNAL', 'APPROVED', p_approved_by from public.campaign_pilots as campaign where campaign.id = p_campaign_pilot_id;
  update public.campaign_creative_briefs set status = 'APPROVED', approved_by = p_approved_by, approved_at = v_now,
    pdf_file_id = p_file_id, updated_at = v_now where id = v_brief.id;
  insert into public.campaign_knowledge_sources (knowledge_set_id, source_type, creative_brief_id, ingestion_status, updated_at)
  values (v_brief.knowledge_set_id, 'CREATIVE_BRIEF', v_brief.id, 'PENDING', v_now)
  on conflict (knowledge_set_id, source_type) do update set creative_brief_id = excluded.creative_brief_id,
    document_version_id = null, openai_file_id = null, vector_store_file_id = null, ingestion_status = 'PENDING',
    sanitized_error = null, updated_at = v_now;
  return p_file_id;
end;
$$;

revoke all on function public.approve_campaign_creative_brief_atomic(uuid, uuid, uuid, uuid, text, text, bigint)
from public, anon, authenticated, authenticator, service_role;
grant execute on function public.approve_campaign_creative_brief_atomic(uuid, uuid, uuid, uuid, text, text, bigint)
to service_role;

notify pgrst, 'reload schema';
