-- Plugin Maker packages are server-mediated. No browser policies.

create table public.plugin_maker_projects (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  created_by uuid not null references public.users_profile(id),
  title text not null check (char_length(title) between 1 and 160),
  slug text not null check (char_length(slug) between 1 and 60),
  kind text not null check (kind in ('skill', 'plugin', 'presentation')),
  platform text not null check (platform in ('claude', 'gpt', 'cursor', 'generic')),
  provider text not null check (char_length(provider) between 1 and 40),
  model text not null check (char_length(model) between 1 and 120),
  brief text not null check (char_length(brief) between 1 and 12000),
  summary text not null default '' check (char_length(summary) <= 2000),
  files jsonb not null check (
    jsonb_typeof(files) = 'array'
    and octet_length(files::text) <= 16000000
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index plugin_maker_projects_brand_updated_idx
  on public.plugin_maker_projects (brand_id, updated_at desc);

alter table public.plugin_maker_projects enable row level security;
alter table public.plugin_maker_projects force row level security;

revoke all on table public.plugin_maker_projects from public, anon, authenticated;
grant select, insert, update, delete on table public.plugin_maker_projects to service_role;
