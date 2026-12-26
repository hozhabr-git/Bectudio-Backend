-- A ticked VIP skill opens at /studio/{slug}. Unticked skills stay under Agents.

alter table public.vip_skills
  add column if not exists studio boolean not null default false;

notify pgrst, 'reload schema';
