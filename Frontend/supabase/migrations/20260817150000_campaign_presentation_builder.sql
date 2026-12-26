-- Presentation Builder is server-mediated. These tables deliberately have no
-- browser policies: campaign authorization is enforced by server actions.

create table public.campaign_presentations (
  id uuid primary key default gen_random_uuid(),
  campaign_pilot_id uuid not null references public.campaign_pilots(id) on delete cascade,
  version integer not null default 1 check (version > 0),
  lifecycle_state text not null default 'DRAFT' check (lifecycle_state in ('DRAFT','STRUCTURED','GENERATED','EVALUATED','READY_TO_PUBLISH','PUBLISHED','STALE')),
  canonical_json jsonb not null,
  content_hash text not null,
  created_by uuid not null references public.users_profile(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  public_token_hash text unique,
  revoked_at timestamptz,
  constraint campaign_presentations_campaign_version_key unique (campaign_pilot_id, version)
);

create table public.campaign_presentation_track_briefs (
  id uuid primary key default gen_random_uuid(),
  presentation_id uuid not null references public.campaign_presentations(id) on delete cascade,
  track_key text not null,
  source_mode text not null check (source_mode in ('BRAINSTORM','MANUAL')),
  content_text text not null check (char_length(content_text) between 1 and 40000),
  brainstorm_text text,
  evaluation_json jsonb,
  evaluation_status text not null default 'NOT_EVALUATED' check (evaluation_status in ('NOT_EVALUATED','ALIGNED','NEEDS_ATTENTION','INSUFFICIENT_EVIDENCE')),
  is_included boolean not null default true,
  version integer not null default 1 check (version > 0),
  created_by uuid not null references public.users_profile(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaign_presentation_track_briefs_identity_key unique (presentation_id, track_key, version)
);

create table public.campaign_presentation_slide_visuals (
  id uuid primary key default gen_random_uuid(),
  presentation_id uuid not null references public.campaign_presentations(id) on delete cascade,
  slide_id text not null,
  version integer not null default 1 check (version > 0),
  visual_asset_id uuid references public.campaign_visual_assets(id),
  visual_brief text not null,
  dependency_snapshot_hash text not null,
  selected boolean not null default false,
  created_by uuid not null references public.users_profile(id),
  created_at timestamptz not null default now(),
  constraint campaign_presentation_slide_visual_versions_key unique (presentation_id, slide_id, version)
);

create table public.campaign_presentation_exports (
  id uuid primary key default gen_random_uuid(),
  presentation_id uuid not null references public.campaign_presentations(id) on delete cascade,
  export_type text not null check (export_type in ('PDF')),
  storage_path text not null,
  content_hash text not null,
  created_by uuid not null references public.users_profile(id),
  created_at timestamptz not null default now()
);

create index campaign_presentations_campaign_updated_idx on public.campaign_presentations (campaign_pilot_id, updated_at desc);
create index campaign_presentation_track_briefs_presentation_idx on public.campaign_presentation_track_briefs (presentation_id, track_key, version desc);
create index campaign_presentation_slide_visuals_presentation_idx on public.campaign_presentation_slide_visuals (presentation_id, slide_id, version desc);

alter table public.campaign_presentations enable row level security;
alter table public.campaign_presentation_track_briefs enable row level security;
alter table public.campaign_presentation_slide_visuals enable row level security;
alter table public.campaign_presentation_exports enable row level security;

revoke all privileges on table public.campaign_presentations, public.campaign_presentation_track_briefs, public.campaign_presentation_slide_visuals, public.campaign_presentation_exports from public, anon, authenticated;
grant select, insert, update on public.campaign_presentations to service_role;
grant select, insert, update on public.campaign_presentation_track_briefs to service_role;
grant select, insert, update on public.campaign_presentation_slide_visuals to service_role;
grant select, insert on public.campaign_presentation_exports to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('campaign-presentation-deliveries', 'campaign-presentation-deliveries', false, 52428800, array['application/pdf','image/png']::text[])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
