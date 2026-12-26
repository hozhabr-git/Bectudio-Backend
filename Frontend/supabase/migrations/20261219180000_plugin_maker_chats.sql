-- Presentation and plugin chats belong to the account that created them,
-- so the same list and history show up in every browser.

create table public.plugin_maker_chats (
  id uuid primary key,
  brand_id uuid not null references public.brands(id) on delete cascade,
  created_by uuid not null references public.users_profile(id),
  maker text not null check (maker in ('plugin', 'presentation')),
  title text not null check (char_length(title) between 1 and 160),
  model text not null default '' check (char_length(model) <= 120),
  skill_name text not null default '' check (char_length(skill_name) <= 80),
  messages jsonb not null check (
    jsonb_typeof(messages) = 'array'
    and octet_length(messages::text) <= 8000000
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index plugin_maker_chats_owner_idx
  on public.plugin_maker_chats (created_by, maker, updated_at desc);

alter table public.plugin_maker_chats enable row level security;
alter table public.plugin_maker_chats force row level security;

revoke all on table public.plugin_maker_chats from public, anon, authenticated;
grant select, insert, update, delete on table public.plugin_maker_chats to service_role;
