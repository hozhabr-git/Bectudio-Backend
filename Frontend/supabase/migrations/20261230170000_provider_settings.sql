-- Provider availability is managed only by the platform administrator.
-- Settings-only credentials are separate from brand_api_keys used by AI clients.
create table if not exists public.provider_settings (
  provider text primary key check (provider in ('OPENROUTER','HIGGSFIELD','COMETAPI','OPENAI','ANTHROPIC')),
  enabled boolean not null default true,
  updated_by uuid references public.users_profile(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.provider_settings enable row level security;
alter table public.provider_settings force row level security;
revoke all on public.provider_settings from public, anon, authenticated;
grant all on public.provider_settings to service_role;
insert into public.provider_settings (provider) values
 ('OPENROUTER'), ('HIGGSFIELD'), ('COMETAPI'), ('OPENAI'), ('ANTHROPIC')
on conflict (provider) do nothing;
create table if not exists public.brand_provider_credentials (
  brand_id uuid not null references public.brands(id) on delete cascade,
  provider text not null references public.provider_settings(provider),
  encrypted_key text not null,
  updated_by uuid references public.users_profile(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (brand_id, provider)
);
alter table public.brand_provider_credentials enable row level security;
alter table public.brand_provider_credentials force row level security;
revoke all on public.brand_provider_credentials from public, anon, authenticated;
grant all on public.brand_provider_credentials to service_role;
notify pgrst, 'reload schema';
