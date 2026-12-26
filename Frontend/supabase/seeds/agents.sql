insert into public.agents (key, name)
values
  ('BRAND_INTEGRATOR_BRAIN', 'Brand Integrator Brain'),
  ('STORY_TELLER', 'Story Teller'),
  ('IMAGE_GENERATOR', 'Image Generator'),
  ('VIDEO_GENERATOR', 'Video Generator'),
  ('CAMPAIGN_MAKER', 'Campaign Maker'),
  ('BRAND_DIGITAL_ACTIVATION', 'Brand Digital Activation'),
  ('CAMPAIGN_STUDIO', 'Campaign Studio'),
  ('AVATAR', 'Brand Promoter'),
  ('DETAIL_DESIGN', 'Detail Design'),
  ('SECURE_CHAT', 'Secure chat'),
  ('BEXLOGIX', 'BexLogix')
on conflict (key) do update
set name = excluded.name;
