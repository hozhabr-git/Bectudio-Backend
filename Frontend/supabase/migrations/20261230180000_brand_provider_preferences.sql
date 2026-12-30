-- Guest eligibility is controlled by administrators, independently of saved keys.
create table if not exists public.brand_provider_preferences (
  brand_id uuid primary key references public.brands(id) on delete cascade,
  is_guest boolean not null default false,
  updated_by uuid references public.users_profile(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.brand_provider_preferences enable row level security;
alter table public.brand_provider_preferences force row level security;
revoke all on public.brand_provider_preferences from public, anon, authenticated;
grant all on public.brand_provider_preferences to service_role;
notify pgrst, 'reload schema';
