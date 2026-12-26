-- Per-user agent access overrides inside a brand.
-- Default behavior remains enabled unless an explicit override row exists.

create table if not exists public.user_agent_overrides (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  user_id uuid not null references public.users_profile(id) on delete cascade,
  agent_id uuid not null references public.agents(id) on delete cascade,
  is_enabled boolean not null default true,
  updated_by uuid references public.users_profile(id),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create unique index if not exists ux_user_agent_overrides_brand_user_agent
  on public.user_agent_overrides (brand_id, user_id, agent_id);

create index if not exists idx_user_agent_overrides_brand_user
  on public.user_agent_overrides (brand_id, user_id);

alter table public.user_agent_overrides enable row level security;
alter table public.user_agent_overrides force row level security;
