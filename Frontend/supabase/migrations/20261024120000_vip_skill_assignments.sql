-- VIP skills are a separate line from the generated general skills.
-- A brand uses general until an admin assigns a VIP skill. Omitting the
-- assignment returns that agent to the general skill.

create table if not exists public.vip_skills (
  agent_key text primary key,
  service text not null,
  name text not null,
  body text not null,
  updated_by uuid references public.users_profile(id),
  updated_at timestamptz not null default now(),
  constraint vip_skills_agent_key_format check (agent_key ~ '^[A-Z][A-Z0-9_]*$'),
  constraint vip_skills_service_format check (service ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint vip_skills_body_length check (char_length(body) between 1 and 200000)
);

create table if not exists public.brand_vip_skill_assignments (
  brand_id uuid not null references public.brands(id) on delete cascade,
  agent_key text not null references public.vip_skills(agent_key) on delete cascade,
  updated_by uuid references public.users_profile(id),
  updated_at timestamptz not null default now(),
  primary key (brand_id, agent_key)
);

alter table public.vip_skills enable row level security;
alter table public.vip_skills force row level security;
alter table public.brand_vip_skill_assignments enable row level security;
alter table public.brand_vip_skill_assignments force row level security;

revoke all on table public.vip_skills from anon, authenticated;
revoke all on table public.brand_vip_skill_assignments from anon, authenticated;
grant all on table public.vip_skills to service_role;
grant all on table public.brand_vip_skill_assignments to service_role;

notify pgrst, 'reload schema';
