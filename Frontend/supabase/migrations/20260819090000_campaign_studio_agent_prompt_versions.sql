create table if not exists public.campaign_studio_agent_prompt_versions (
  id uuid primary key default gen_random_uuid(),
  agent_key text not null check (agent_key in (
    'CREATIVE_STRATEGY_BRAINSTORM','CREATIVE_STRATEGY_EVALUATOR',
    'VISUAL_DEVELOPMENT_BRAINSTORM','VISUAL_DEVELOPMENT_EVALUATOR',
    'CREATIVE_DEVELOPMENT_BRAINSTORM','CREATIVE_DEVELOPMENT_EVALUATOR'
  )),
  version integer not null check (version > 0),
  system_prompt text not null check (char_length(btrim(system_prompt)) between 40 and 20000),
  content_hash text not null check (content_hash ~ '^[a-f0-9]{64}$'),
  is_active boolean not null default true,
  created_by uuid not null references public.users_profile(id),
  created_at timestamptz not null default now(),
  unique (agent_key, version)
);

create unique index if not exists campaign_studio_agent_prompt_one_active_idx
  on public.campaign_studio_agent_prompt_versions(agent_key) where is_active;

alter table public.campaign_studio_agent_prompt_versions enable row level security;
alter table public.campaign_studio_agent_prompt_versions force row level security;
revoke all on public.campaign_studio_agent_prompt_versions from public, anon, authenticated;
grant all on public.campaign_studio_agent_prompt_versions to service_role;

create or replace function public.publish_campaign_studio_agent_prompt_atomic(
  p_agent_key text, p_system_prompt text, p_content_hash text, p_created_by uuid
) returns integer language plpgsql security definer set search_path = public as $$
declare v_version integer;
begin
  if p_agent_key not in ('CREATIVE_STRATEGY_BRAINSTORM','CREATIVE_STRATEGY_EVALUATOR','VISUAL_DEVELOPMENT_BRAINSTORM','VISUAL_DEVELOPMENT_EVALUATOR','CREATIVE_DEVELOPMENT_BRAINSTORM','CREATIVE_DEVELOPMENT_EVALUATOR') then raise exception 'Unknown Campaign Studio agent.'; end if;
  if char_length(btrim(p_system_prompt)) not between 40 and 20000 or p_content_hash !~ '^[a-f0-9]{64}$' then raise exception 'Invalid Campaign Studio prompt.'; end if;
  if not exists (select 1 from public.users_profile where id = p_created_by and global_role = 'PLATFORM_OWNER') then raise exception 'Platform Owner is required.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('campaign-studio-agent-prompt:' || p_agent_key, 0));
  select coalesce(max(version), 0) + 1 into v_version from public.campaign_studio_agent_prompt_versions where agent_key = p_agent_key;
  update public.campaign_studio_agent_prompt_versions set is_active = false where agent_key = p_agent_key and is_active;
  insert into public.campaign_studio_agent_prompt_versions(agent_key,version,system_prompt,content_hash,is_active,created_by) values(p_agent_key,v_version,btrim(p_system_prompt),p_content_hash,true,p_created_by);
  return v_version;
end $$;
revoke all on function public.publish_campaign_studio_agent_prompt_atomic(text,text,text,uuid) from public, anon, authenticated;
grant execute on function public.publish_campaign_studio_agent_prompt_atomic(text,text,text,uuid) to service_role;
