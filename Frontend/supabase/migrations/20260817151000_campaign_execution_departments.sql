-- The execution catalog is operational data. Replace legacy creative asset
-- choices with Kanoon Iran Novin's approved departments; do not retain the
-- excluded Studio Khat Farzi or Novin Travel rows.
-- Preserve historical Asset references while removing legacy choices from the
-- active composer. Sort orders move aside because the catalog enforces them
-- as unique operational identifiers.
update public.campaign_creative_asset_types
set is_active = false, sort_order = sort_order + 100, updated_at = now();

insert into public.campaign_creative_asset_types
  (key, label, kind, guidance, default_touchpoint, sort_order, aspect_ratio)
values
  ('DIGITAL_MARKETING', 'Digital Marketing', 'TEXT', 'Digital channel strategy, performance approach, conversion path and measurable execution plan.', 'DIGITAL', 1, 'auto'),
  ('FILM_PRODUCTION', 'Film Production', 'TEXT', 'Film or commercial treatment, production approach, narrative and deliverables.', 'FILM', 2, 'auto'),
  ('STRATEGY', 'Strategy', 'TEXT', 'Strategic recommendation, planning logic and decision framework for this campaign.', 'CAMPAIGN_STRATEGY', 3, 'auto'),
  ('GRAPHIC_ATELIER', 'Graphic Atelier', 'IMAGE', 'Graphic design system and campaign artwork for the agreed touchpoints.', 'PRINT', 4, '4:5'),
  ('ENVIRONMENTAL_MEDIA', 'Environmental Media', 'IMAGE', 'Out-of-home and environmental media execution designed for the selected locations.', 'OOH', 5, '16:9'),
  ('EVENT_MANAGEMENT', 'Event Management', 'TEXT', 'Event concept, experience flow, operational plan and audience engagement approach.', 'EVENT', 6, 'auto'),
  ('INTERIOR_DESIGN', 'Interior Design', 'IMAGE', 'Spatial design, decor and physical environment execution for the campaign.', 'SPACE', 7, '16:9'),
  ('ADVERTISING_PHOTOGRAPHY', 'Advertising Photography', 'IMAGE', 'Photography concept and image execution for campaign communication.', 'PHOTOGRAPHY', 8, '4:5'),
  ('VFX', 'Visual Effects', 'IMAGE', 'Visual-effects concept, production treatment and compositing direction.', 'FILM', 9, '16:9'),
  ('SOUND_MUSIC', 'Sound & Music', 'TEXT', 'Sound identity, music direction and audio production approach.', 'AUDIO', 10, 'auto'),
  ('IN_PERSON_MEDIA', 'In-person Media', 'IMAGE', 'Face-to-face activation and physical-media execution at audience touchpoints.', 'ACTIVATION', 11, '16:9'),
  ('SPORTS_SPONSORSHIP', 'Sports Sponsorship', 'TEXT', 'Sponsorship platform, rights activation and campaign integration approach.', 'SPONSORSHIP', 12, 'auto'),
  ('DIGITAL_PRINT', 'Digital Print', 'IMAGE', 'Print-ready campaign materials, formats and production specifications.', 'PRINT', 13, '4:5'),
  ('THINK_TANK', 'Think Tank', 'TEXT', 'Ideas, strategic hypotheses and campaign innovation recommendations.', 'CAMPAIGN_STRATEGY', 14, 'auto')
on conflict (key) do update set
  label = excluded.label, kind = excluded.kind, guidance = excluded.guidance,
  default_touchpoint = excluded.default_touchpoint, sort_order = excluded.sort_order,
  aspect_ratio = excluded.aspect_ratio, is_active = true, updated_at = now();
