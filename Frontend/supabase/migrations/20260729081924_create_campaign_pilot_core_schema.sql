-- Core, server-only data model for the provisional Campaign Studio Pilot.
create table public.campaign_pilots (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  name text not null,
  description text,
  lifecycle_status text not null default 'DRAFT',
  created_by uuid not null references public.users_profile(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaign_pilots_name_not_blank
    check (btrim(name) <> ''),
  constraint campaign_pilots_lifecycle_status_check
    check (lifecycle_status in ('DRAFT', 'ACTIVE', 'ARCHIVED'))
);

comment on table public.campaign_pilots is
  'Provisional Campaign Studio Pilot campaigns scoped to a Brand.';

create table public.campaign_pilot_documents (
  id uuid primary key default gen_random_uuid(),
  campaign_pilot_id uuid not null
    references public.campaign_pilots(id) on delete cascade,
  document_type text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaign_pilot_documents_type_check
    check (
      document_type in (
        'CLIENT_BRIEF',
        'RESEARCH_REPORT',
        'STRATEGIC_DIAGNOSIS',
        'CAMPAIGN_STRATEGY',
        'MEDIA_PLAN'
      )
    ),
  constraint campaign_pilot_documents_slot_key
    unique (campaign_pilot_id, document_type)
);

comment on table public.campaign_pilot_documents is
  'Provisional Campaign Studio Pilot logical strategy-document slots.';

create table public.campaign_pilot_document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null
    references public.campaign_pilot_documents(id) on delete cascade,
  file_id uuid not null references public.files(id),
  version_number integer not null,
  is_current boolean not null default true,
  review_status text not null,
  uploaded_by uuid not null references public.users_profile(id),
  created_at timestamptz not null default now(),
  constraint campaign_pilot_document_versions_number_check
    check (version_number > 0),
  constraint campaign_pilot_document_versions_review_status_check
    check (
      review_status in (
        'NOT_REQUIRED',
        'DRAFT',
        'SUBMITTED_FOR_REVIEW',
        'CHANGES_REQUESTED',
        'APPROVED'
      )
    ),
  constraint campaign_pilot_document_versions_number_key
    unique (document_id, version_number)
);

comment on table public.campaign_pilot_document_versions is
  'Provisional Campaign Studio Pilot immutable document-version sources.';

create table public.campaign_pilot_document_review_events (
  id uuid primary key default gen_random_uuid(),
  document_version_id uuid not null
    references public.campaign_pilot_document_versions(id) on delete cascade,
  event_type text not null,
  actor_id uuid not null references public.users_profile(id),
  note text,
  created_at timestamptz not null default now(),
  constraint campaign_pilot_document_review_events_type_check
    check (
      event_type in (
        'SUBMITTED_FOR_REVIEW',
        'CHANGES_REQUESTED',
        'APPROVED'
      )
    )
);

comment on table public.campaign_pilot_document_review_events is
  'Provisional Campaign Studio Pilot immutable Phase 2 review decisions.';

create table public.campaign_pilot_brain_builds (
  id uuid primary key default gen_random_uuid(),
  campaign_pilot_id uuid not null
    references public.campaign_pilots(id) on delete cascade,
  build_number integer not null,
  provider text not null default 'openai',
  vector_store_id text,
  status text not null default 'PENDING',
  started_by uuid references public.users_profile(id),
  started_at timestamptz,
  completed_at timestamptz,
  sanitized_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaign_pilot_brain_builds_number_check
    check (build_number > 0),
  constraint campaign_pilot_brain_builds_provider_not_blank
    check (btrim(provider) <> ''),
  constraint campaign_pilot_brain_builds_status_check
    check (status in ('PENDING', 'BUILDING', 'READY', 'FAILED', 'STALE')),
  constraint campaign_pilot_brain_builds_number_key
    unique (campaign_pilot_id, build_number),
  constraint campaign_pilot_brain_builds_vector_store_key
    unique (vector_store_id)
);

comment on table public.campaign_pilot_brain_builds is
  'Provisional Campaign Studio Pilot Campaign Brain build history.';

create table public.campaign_pilot_brain_build_inputs (
  id uuid primary key default gen_random_uuid(),
  brain_build_id uuid not null
    references public.campaign_pilot_brain_builds(id) on delete cascade,
  document_version_id uuid not null
    references public.campaign_pilot_document_versions(id),
  document_type text not null,
  file_id uuid not null references public.files(id),
  openai_file_id text,
  vector_store_file_id text,
  ingestion_status text not null default 'PENDING',
  sanitized_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaign_pilot_brain_build_inputs_document_type_check
    check (
      document_type in (
        'CLIENT_BRIEF',
        'RESEARCH_REPORT',
        'STRATEGIC_DIAGNOSIS',
        'CAMPAIGN_STRATEGY',
        'MEDIA_PLAN'
      )
    ),
  constraint campaign_pilot_brain_build_inputs_status_check
    check (
      ingestion_status in (
        'PENDING',
        'UPLOADING',
        'INDEXING',
        'READY',
        'FAILED'
      )
    ),
  constraint campaign_pilot_brain_build_inputs_type_key
    unique (brain_build_id, document_type),
  constraint campaign_pilot_brain_build_inputs_version_key
    unique (brain_build_id, document_version_id)
);

comment on table public.campaign_pilot_brain_build_inputs is
  'Provisional Campaign Studio Pilot reproducible Campaign Brain inputs.';

-- Query and integrity indexes not already supplied by primary/unique keys.
create index campaign_pilots_brand_created_at_idx
  on public.campaign_pilots (brand_id, created_at desc);

create unique index campaign_pilot_document_versions_one_current_idx
  on public.campaign_pilot_document_versions (document_id)
  where is_current = true;

create index campaign_pilot_document_review_events_history_idx
  on public.campaign_pilot_document_review_events (
    document_version_id,
    created_at desc
  );

create unique index campaign_pilot_brain_builds_one_building_idx
  on public.campaign_pilot_brain_builds (campaign_pilot_id)
  where status = 'BUILDING';

create index campaign_pilot_brain_build_inputs_retry_idx
  on public.campaign_pilot_brain_build_inputs (
    ingestion_status,
    updated_at
  )
  where ingestion_status <> 'READY';

-- Keep ownership explicit and aligned with the existing app-owned schema.
alter table public.campaign_pilots owner to postgres;
alter table public.campaign_pilot_documents owner to postgres;
alter table public.campaign_pilot_document_versions owner to postgres;
alter table public.campaign_pilot_document_review_events owner to postgres;
alter table public.campaign_pilot_brain_builds owner to postgres;
alter table public.campaign_pilot_brain_build_inputs owner to postgres;

-- Admin Console only: deny all browser roles and force RLS without policies.
alter table public.campaign_pilots enable row level security;
alter table public.campaign_pilot_documents enable row level security;
alter table public.campaign_pilot_document_versions enable row level security;
alter table public.campaign_pilot_document_review_events
  enable row level security;
alter table public.campaign_pilot_brain_builds enable row level security;
alter table public.campaign_pilot_brain_build_inputs enable row level security;

alter table public.campaign_pilots force row level security;
alter table public.campaign_pilot_documents force row level security;
alter table public.campaign_pilot_document_versions force row level security;
alter table public.campaign_pilot_document_review_events
  force row level security;
alter table public.campaign_pilot_brain_builds force row level security;
alter table public.campaign_pilot_brain_build_inputs force row level security;

-- Reset broad future-object defaults before granting the server role only what
-- the Pilot services need. No table receives DELETE or elevated DDL privileges.
revoke all privileges on table
  public.campaign_pilots,
  public.campaign_pilot_documents,
  public.campaign_pilot_document_versions,
  public.campaign_pilot_document_review_events,
  public.campaign_pilot_brain_builds,
  public.campaign_pilot_brain_build_inputs
from public, anon, authenticated, authenticator, service_role;

grant select, insert on table public.campaign_pilots to service_role;
grant update (
  name,
  description,
  lifecycle_status,
  updated_at
) on table public.campaign_pilots to service_role;

grant select, insert on table public.campaign_pilot_documents to service_role;
grant update (updated_at)
  on table public.campaign_pilot_documents to service_role;

grant select, insert
  on table public.campaign_pilot_document_versions to service_role;
grant update (is_current, review_status)
  on table public.campaign_pilot_document_versions to service_role;

grant select, insert
  on table public.campaign_pilot_document_review_events to service_role;

grant select, insert on table public.campaign_pilot_brain_builds
  to service_role;
grant update (
  vector_store_id,
  status,
  started_by,
  started_at,
  completed_at,
  sanitized_error,
  updated_at
) on table public.campaign_pilot_brain_builds to service_role;

grant select, insert on table public.campaign_pilot_brain_build_inputs
  to service_role;
grant update (
  openai_file_id,
  vector_store_file_id,
  ingestion_status,
  sanitized_error,
  updated_at
) on table public.campaign_pilot_brain_build_inputs to service_role;

-- Campaign creation spans the Campaign row and its five required document
-- slots. The Pilot table ACL intentionally grants no DELETE, so a client-side
-- compensation sequence cannot safely remove a partial Campaign. Keep the
-- operation transaction-atomic and invoker-scoped instead.
create or replace function public.create_campaign_pilot_atomic(
  p_brand_id uuid,
  p_name text,
  p_description text,
  p_created_by uuid
)
returns uuid
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_campaign_id uuid;
begin
  if p_brand_id is null or not exists (
    select 1
    from public.brands
    where id = p_brand_id
  ) then
    raise exception using
      errcode = 'P0002',
      message = 'Campaign Client Brand not found.';
  end if;

  if nullif(btrim(p_name), '') is null then
    raise exception using
      errcode = '22023',
      message = 'Campaign name is required.';
  end if;

  insert into public.campaign_pilots (
    brand_id,
    name,
    description,
    created_by
  )
  values (
    p_brand_id,
    btrim(p_name),
    nullif(btrim(p_description), ''),
    p_created_by
  )
  returning id into v_campaign_id;

  insert into public.campaign_pilot_documents (
    campaign_pilot_id,
    document_type
  )
  select
    v_campaign_id,
    slot.document_type
  from unnest(array[
    'CLIENT_BRIEF',
    'RESEARCH_REPORT',
    'STRATEGIC_DIAGNOSIS',
    'CAMPAIGN_STRATEGY',
    'MEDIA_PLAN'
  ]::text[]) as slot(document_type);

  return v_campaign_id;
end;
$$;

comment on function public.create_campaign_pilot_atomic(
  uuid,
  text,
  text,
  uuid
) is
  'Creates one Campaign Pilot and its five strategy-document slots atomically.';

revoke all on function public.create_campaign_pilot_atomic(
  uuid,
  text,
  text,
  uuid
) from public, anon, authenticated, authenticator, service_role;

grant execute on function public.create_campaign_pilot_atomic(
  uuid,
  text,
  text,
  uuid
) to service_role;

notify pgrst, 'reload schema';
