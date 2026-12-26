-- Campaign Studio is assigned per brand member from User Agent Access.
-- An enabled override reveals the Campaign Studio navigation for that user.

insert into public.agents (key, name, is_active)
values
  ('CAMPAIGN_STUDIO', 'Campaign Studio', true)
on conflict (key) do update
  set name = excluded.name,
      is_active = true;

notify pgrst, 'reload schema';
