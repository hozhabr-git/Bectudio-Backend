-- Conversation sheet index per user/brand/skill. Replaces browser localStorage
-- so the same account sees the same chat sheets on every device.

create table if not exists public.agent_skill_chat_indexes (
  brand_id uuid not null references public.brands(id) on delete cascade,
  user_id uuid not null references public.users_profile(id) on delete cascade,
  memory_key text not null,
  index_json jsonb not null
    check (jsonb_typeof(index_json) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (brand_id, user_id, memory_key),
  constraint agent_skill_chat_indexes_memory_key_length
    check (char_length(memory_key) between 1 and 200)
);

alter table public.agent_skill_chat_indexes enable row level security;
alter table public.agent_skill_chat_indexes force row level security;

create index if not exists agent_skill_chat_indexes_user_idx
  on public.agent_skill_chat_indexes (user_id, updated_at desc);

notify pgrst, 'reload schema';
