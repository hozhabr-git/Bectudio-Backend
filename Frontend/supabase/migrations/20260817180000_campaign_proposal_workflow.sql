-- Proposal Builder workflow. All access is server-mediated through
-- requireCampaignStudioPilotUser; browser roles have no table privileges.

create table public.campaign_proposal_workflows (
  id uuid primary key default gen_random_uuid(),
  campaign_pilot_id uuid not null unique references public.campaign_pilots(id) on delete cascade,
  status text not null default 'TRACKS' check (status in ('TRACKS','ARCHITECTURE','VISUALS','READY_TO_PUBLISH','PUBLISHED','STALE')),
  architecture_version integer not null default 0 check (architecture_version >= 0),
  architecture_frozen_at timestamptz,
  architecture_frozen_by uuid references public.users_profile(id),
  brand_logo_path text,
  kanoon_logo_path text,
  created_by uuid not null references public.users_profile(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.campaign_proposal_track_entries (
  id uuid primary key default gen_random_uuid(),
  workflow_id uuid not null references public.campaign_proposal_workflows(id) on delete cascade,
  track_key text not null,
  track_label text not null,
  source_mode text check (source_mode in ('MANUAL','BRAINSTORM')),
  content_text text,
  brainstorm_text text,
  evaluation_json jsonb,
  evaluation_status text not null default 'NOT_EVALUATED' check (evaluation_status in ('NOT_EVALUATED','ALIGNED','NEEDS_ATTENTION','INSUFFICIENT_EVIDENCE')),
  approved_at timestamptz,
  approved_by uuid references public.users_profile(id),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique(workflow_id, track_key),
  constraint campaign_proposal_track_content check (content_text is null or char_length(content_text) <= 40000)
);

create table public.campaign_proposal_slides (
  id uuid primary key default gen_random_uuid(),
  workflow_id uuid not null references public.campaign_proposal_workflows(id) on delete cascade,
  track_entry_id uuid references public.campaign_proposal_track_entries(id) on delete set null,
  architecture_version integer not null check (architecture_version > 0),
  position integer not null check (position > 0),
  is_included boolean not null default true,
  title text not null check (char_length(title) between 1 and 240),
  body text not null check (char_length(body) between 1 and 12000),
  narrative_role text not null check (char_length(narrative_role) between 1 and 120),
  visual_brief text not null check (char_length(visual_brief) between 1 and 4000),
  frozen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(workflow_id, architecture_version, position)
);

create table public.campaign_proposal_slide_visuals (
  id uuid primary key default gen_random_uuid(),
  slide_id uuid not null references public.campaign_proposal_slides(id) on delete cascade,
  version integer not null check (version > 0),
  storage_path text not null,
  dependency_snapshot_hash text not null,
  created_by uuid not null references public.users_profile(id),
  created_at timestamptz not null default now(),
  selected boolean not null default false,
  unique(slide_id, version)
);

create index campaign_proposal_track_entries_workflow_idx on public.campaign_proposal_track_entries(workflow_id, track_key);
create index campaign_proposal_slides_workflow_idx on public.campaign_proposal_slides(workflow_id, architecture_version, position);
create index campaign_proposal_slide_visuals_slide_idx on public.campaign_proposal_slide_visuals(slide_id, version desc);

alter table public.campaign_proposal_workflows enable row level security;
alter table public.campaign_proposal_track_entries enable row level security;
alter table public.campaign_proposal_slides enable row level security;
alter table public.campaign_proposal_slide_visuals enable row level security;

revoke all on public.campaign_proposal_workflows, public.campaign_proposal_track_entries, public.campaign_proposal_slides, public.campaign_proposal_slide_visuals from public, anon, authenticated;
grant select, insert, update, delete on public.campaign_proposal_workflows, public.campaign_proposal_track_entries, public.campaign_proposal_slides, public.campaign_proposal_slide_visuals to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('campaign-presentation-deliveries', 'campaign-presentation-deliveries', false, 52428800, array['application/pdf','image/png']::text[])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
