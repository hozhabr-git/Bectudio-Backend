-- A plugin upload is one group of skills. Update replaces that whole group
-- from a new zip, the same way the plugin was added.

alter table public.vip_skills
  add column if not exists plugin_key text,
  add column if not exists plugin_name text;

alter table public.vip_skills
  drop constraint if exists vip_skills_plugin_key_format;

alter table public.vip_skills
  add constraint vip_skills_plugin_key_format
  check (plugin_key is null or plugin_key ~ '^[A-Z][A-Z0-9_]*$');

create index if not exists vip_skills_plugin_key_idx
  on public.vip_skills (plugin_key);

-- Skills imported before plugin groups existed can share one shorter name,
-- such as "skills Brand" plus "skills Brand Copywriter".
update public.vip_skills as skill
set
  plugin_key = root.agent_key,
  plugin_name = root.name
from public.vip_skills as root
where skill.plugin_key is null
  and root.runtime_agent_key = 'PLUGIN'
  and root.name ilike 'skills %'
  and (
    skill.agent_key = root.agent_key
    or skill.name ilike root.name || ' %'
  )
  and not exists (
    select 1
    from public.vip_skills as shorter
    where shorter.runtime_agent_key = 'PLUGIN'
      and shorter.name ilike 'skills %'
      and root.name ilike shorter.name || ' %'
      and char_length(shorter.name) < char_length(root.name)
  );

notify pgrst, 'reload schema';
