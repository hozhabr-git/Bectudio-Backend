-- Inner zip name for a skill imported from a zip of zips.
-- Studio skills are assigned on their own. Other skills stay grouped by this zip.

alter table public.vip_skills
  add column if not exists zip_group text;

create index if not exists vip_skills_zip_group_idx
  on public.vip_skills (plugin_key, zip_group);

notify pgrst, 'reload schema';
