-- Each VIP skill runs as one general agent type (Graphic Designer, Director, and
-- the rest of the catalog). The type chooses the chat and generator controls.

alter table public.vip_skills
  add column if not exists runtime_agent_key text not null default 'SECURE_CHAT';

notify pgrst, 'reload schema';
