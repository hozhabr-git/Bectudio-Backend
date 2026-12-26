-- Records which Campaign Studio project a brand member was assigned to.

create table if not exists public.brand_member_project_assignments (
  membership_id uuid primary key
    references public.brand_memberships(id) on delete cascade,
  campaign_pilot_id uuid not null
    references public.campaign_pilots(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.brand_member_project_assignments enable row level security;
alter table public.brand_member_project_assignments force row level security;

notify pgrst, 'reload schema';
