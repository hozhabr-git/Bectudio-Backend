-- Campaign-local knowledge and Creative Brief workspace for Creative Ideation Copilot.
-- This migration intentionally does not alter the five upstream Campaign document slots.

create table public.campaign_knowledge_sets (
  id uuid primary key default gen_random_uuid(),
  campaign_pilot_id uuid not null references public.campaign_pilots(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  vector_store_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaign_knowledge_sets_campaign_key unique (campaign_pilot_id),
  constraint campaign_knowledge_sets_vector_store_key unique (vector_store_id)
);

create table public.campaign_creative_briefs (
  id uuid primary key default gen_random_uuid(),
  campaign_pilot_id uuid not null references public.campaign_pilots(id) on delete cascade,
  knowledge_set_id uuid not null references public.campaign_knowledge_sets(id) on delete cascade,
  status text not null default 'DRAFT',
  language_code text not null default 'en',
  tone_adaptation_required boolean,
  approved_by uuid references public.users_profile(id),
  approved_at timestamptz,
  pdf_file_id uuid references public.files(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaign_creative_briefs_campaign_key unique (campaign_pilot_id),
  constraint campaign_creative_briefs_status_check check (status in ('DRAFT','APPROVED')),
  constraint campaign_creative_briefs_language_not_blank check (btrim(language_code) <> ''),
  constraint campaign_creative_briefs_approval_consistent check (
    (status = 'DRAFT' and approved_by is null and approved_at is null)
    or (status = 'APPROVED' and approved_by is not null and approved_at is not null)
  )
);

create table public.campaign_creative_brief_sections (
  id uuid primary key default gen_random_uuid(),
  creative_brief_id uuid not null references public.campaign_creative_briefs(id) on delete cascade,
  section_key text not null,
  content text not null default '',
  marked_done boolean not null default false,
  sort_order smallint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaign_creative_brief_sections_key_check check (section_key in (
    'BIG_IDEA','CREATIVE_PLATFORM','CAMPAIGN_THEME','BRAND_NARRATIVE','STORYTELLING',
    'MESSAGING_HIERARCHY','CREATIVE_TERRITORIES','KEY_VISUAL_DIRECTION','TONE_ADAPTATION'
  )),
  constraint campaign_creative_brief_sections_order_check check (sort_order between 1 and 9),
  constraint campaign_creative_brief_sections_key unique (creative_brief_id, section_key),
  constraint campaign_creative_brief_sections_order_key unique (creative_brief_id, sort_order)
);

create table public.campaign_creative_threads (
  id uuid primary key default gen_random_uuid(),
  creative_brief_id uuid not null references public.campaign_creative_briefs(id) on delete cascade,
  agent_kind text not null,
  section_key text,
  openai_previous_response_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaign_creative_threads_agent_check check (agent_kind in ('BRAINSTORMER','EVALUATOR')),
  constraint campaign_creative_threads_section_check check (section_key is null or section_key in (
    'BIG_IDEA','CREATIVE_PLATFORM','CAMPAIGN_THEME','BRAND_NARRATIVE','STORYTELLING',
    'MESSAGING_HIERARCHY','CREATIVE_TERRITORIES','KEY_VISUAL_DIRECTION','TONE_ADAPTATION'
  )),
  constraint campaign_creative_threads_scope_key unique nulls not distinct
    (creative_brief_id, agent_kind, section_key)
);

create table public.campaign_creative_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.campaign_creative_threads(id) on delete cascade,
  role text not null,
  content text not null,
  sources jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  constraint campaign_creative_messages_role_check check (role in ('USER','ASSISTANT')),
  constraint campaign_creative_messages_content_not_blank check (btrim(content) <> ''),
  constraint campaign_creative_messages_sources_array check (jsonb_typeof(sources) = 'array')
);

create table public.campaign_creative_evaluations (
  id uuid primary key default gen_random_uuid(),
  creative_brief_id uuid not null references public.campaign_creative_briefs(id) on delete cascade,
  section_key text,
  status text not null,
  explanation text not null,
  recommended_text text,
  sources jsonb not null default '[]'::jsonb,
  resolved_at timestamptz,
  created_by uuid not null references public.users_profile(id),
  created_at timestamptz not null default now(),
  constraint campaign_creative_evaluations_status_check check (status in ('ALIGNED','NEEDS_ATTENTION','INSUFFICIENT_EVIDENCE')),
  constraint campaign_creative_evaluations_section_check check (section_key is null or section_key in (
    'BIG_IDEA','CREATIVE_PLATFORM','CAMPAIGN_THEME','BRAND_NARRATIVE','STORYTELLING',
    'MESSAGING_HIERARCHY','CREATIVE_TERRITORIES','KEY_VISUAL_DIRECTION','TONE_ADAPTATION'
  )),
  constraint campaign_creative_evaluations_sources_array check (jsonb_typeof(sources) = 'array')
);

create table public.campaign_creative_assets (
  id uuid primary key default gen_random_uuid(),
  creative_brief_id uuid not null references public.campaign_creative_briefs(id) on delete cascade,
  storage_path text not null,
  original_name text not null,
  mime_type text not null,
  size_bytes bigint not null,
  caption text,
  alt_text text,
  sort_order smallint not null,
  uploaded_by uuid not null references public.users_profile(id),
  created_at timestamptz not null default now(),
  constraint campaign_creative_assets_mime_check check (mime_type in ('image/jpeg','image/png','image/webp')),
  constraint campaign_creative_assets_size_check check (size_bytes > 0 and size_bytes <= 10485760),
  constraint campaign_creative_assets_order_check check (sort_order between 1 and 6),
  constraint campaign_creative_assets_path_key unique (storage_path),
  constraint campaign_creative_assets_order_key unique (creative_brief_id, sort_order)
);

create table public.campaign_knowledge_sources (
  id uuid primary key default gen_random_uuid(),
  knowledge_set_id uuid not null references public.campaign_knowledge_sets(id) on delete cascade,
  source_type text not null,
  document_version_id uuid references public.campaign_pilot_document_versions(id),
  creative_brief_id uuid references public.campaign_creative_briefs(id),
  openai_file_id text,
  vector_store_file_id text,
  ingestion_status text not null default 'PENDING',
  sanitized_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaign_knowledge_sources_type_check check (source_type in (
    'CLIENT_BRIEF','RESEARCH_REPORT','STRATEGIC_DIAGNOSIS','CAMPAIGN_STRATEGY','MEDIA_PLAN','CREATIVE_BRIEF'
  )),
  constraint campaign_knowledge_sources_status_check check (ingestion_status in ('PENDING','UPLOADING','INDEXING','READY','FAILED')),
  constraint campaign_knowledge_sources_exactly_one_source check (
    (document_version_id is not null)::int + (creative_brief_id is not null)::int = 1
  ),
  constraint campaign_knowledge_sources_type_key unique (knowledge_set_id, source_type)
);

create index campaign_creative_messages_thread_created_idx on public.campaign_creative_messages (thread_id, created_at);
create index campaign_creative_evaluations_brief_created_idx on public.campaign_creative_evaluations (creative_brief_id, section_key, created_at desc);
create index campaign_knowledge_sources_retry_idx on public.campaign_knowledge_sources (ingestion_status, updated_at) where ingestion_status <> 'READY';

alter table public.campaign_knowledge_sets enable row level security;
alter table public.campaign_creative_briefs enable row level security;
alter table public.campaign_creative_brief_sections enable row level security;
alter table public.campaign_creative_threads enable row level security;
alter table public.campaign_creative_messages enable row level security;
alter table public.campaign_creative_evaluations enable row level security;
alter table public.campaign_creative_assets enable row level security;
alter table public.campaign_knowledge_sources enable row level security;
alter table public.campaign_knowledge_sets force row level security;
alter table public.campaign_creative_briefs force row level security;
alter table public.campaign_creative_brief_sections force row level security;
alter table public.campaign_creative_threads force row level security;
alter table public.campaign_creative_messages force row level security;
alter table public.campaign_creative_evaluations force row level security;
alter table public.campaign_creative_assets force row level security;
alter table public.campaign_knowledge_sources force row level security;

revoke all privileges on table public.campaign_knowledge_sets, public.campaign_creative_briefs,
  public.campaign_creative_brief_sections, public.campaign_creative_threads,
  public.campaign_creative_messages, public.campaign_creative_evaluations,
  public.campaign_creative_assets, public.campaign_knowledge_sources
from public, anon, authenticated, authenticator, service_role;

grant select, insert, update on table public.campaign_knowledge_sets to service_role;
grant select, insert, update on table public.campaign_creative_briefs to service_role;
grant select, insert, update on table public.campaign_creative_brief_sections to service_role;
grant select, insert, update on table public.campaign_creative_threads to service_role;
grant select, insert on table public.campaign_creative_messages to service_role;
grant select, insert, update on table public.campaign_creative_evaluations to service_role;
grant select, insert, update, delete on table public.campaign_creative_assets to service_role;
grant select, insert, update on table public.campaign_knowledge_sources to service_role;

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

  select brief.* into v_brief
  from public.campaign_creative_briefs as brief
  where brief.id = p_creative_brief_id
    and brief.campaign_pilot_id = p_campaign_pilot_id
  for update;

  if not found then raise exception using errcode = 'P0002', message = 'Creative Brief not found.'; end if;
  if v_brief.status <> 'DRAFT' then raise exception using errcode = '23505', message = 'Creative Brief is already approved.'; end if;

  v_required_count := case when v_brief.tone_adaptation_required is true then 9 else 8 end;
  if (
    select count(*)
    from public.campaign_creative_brief_sections as section
    where section.creative_brief_id = v_brief.id
      and btrim(section.content) <> ''
      and (section.section_key <> 'TONE_ADAPTATION' or v_brief.tone_adaptation_required is true)
  ) <> v_required_count then
    raise exception using errcode = '23514', message = 'Complete every required Creative Brief section.';
  end if;

  if exists (
    select 1
    from public.campaign_creative_brief_sections as section
    where section.creative_brief_id = v_brief.id
      and (section.section_key <> 'TONE_ADAPTATION' or v_brief.tone_adaptation_required is true)
      and not exists (
        select 1 from public.campaign_creative_evaluations as evaluation
        where evaluation.creative_brief_id = v_brief.id
          and evaluation.section_key = section.section_key
      )
  ) then
    raise exception using errcode = '23514', message = 'Run a full alignment review before approval.';
  end if;

  if exists (
    select 1 from public.campaign_creative_evaluations as evaluation
    where evaluation.creative_brief_id = v_brief.id
      and evaluation.status <> 'ALIGNED'
      and evaluation.resolved_at is null
  ) then
    raise exception using errcode = '23514', message = 'Resolve the remaining alignment suggestions before approval.';
  end if;

  insert into public.files (id, brand_id, storage_path, original_name, mime_type, size_bytes, visibility, status, uploaded_by)
  select p_file_id, campaign.brand_id, p_storage_path, p_original_name, 'application/pdf', p_size_bytes,
    'HELIO_INTERNAL', 'APPROVED', p_approved_by
  from public.campaign_pilots as campaign
  where campaign.id = p_campaign_pilot_id;

  update public.campaign_creative_briefs
  set status = 'APPROVED', approved_by = p_approved_by, approved_at = v_now,
    pdf_file_id = p_file_id, updated_at = v_now
  where id = v_brief.id;

  insert into public.campaign_knowledge_sources (
    knowledge_set_id, source_type, creative_brief_id, ingestion_status, updated_at
  ) values (
    v_brief.knowledge_set_id, 'CREATIVE_BRIEF', v_brief.id, 'PENDING', v_now
  )
  on conflict (knowledge_set_id, source_type) do update
  set creative_brief_id = excluded.creative_brief_id,
      document_version_id = null,
      openai_file_id = null,
      vector_store_file_id = null,
      ingestion_status = 'PENDING',
      sanitized_error = null,
      updated_at = v_now;

  return p_file_id;
end;
$$;

revoke all on function public.approve_campaign_creative_brief_atomic(
  uuid, uuid, uuid, uuid, text, text, bigint
) from public, anon, authenticated, authenticator, service_role;
grant execute on function public.approve_campaign_creative_brief_atomic(
  uuid, uuid, uuid, uuid, text, text, bigint
) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('campaign-creative-assets', 'campaign-creative-assets', false, 10485760,
  array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

notify pgrst, 'reload schema';
