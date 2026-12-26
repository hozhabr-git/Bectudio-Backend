-- Creative Asset types carry their own canvas shape.
--
-- Image generation was pinned to 16:9 for every type, which is wrong for the
-- shapes a campaign actually ships: a Landing Page and a UX / UI screen are
-- tall, a social cut is square or vertical, a Storyboard frame is wide. The
-- shape belongs to the Asset type, and Asset types are editable operational
-- data, so it belongs in the catalog rather than in code.

alter table public.campaign_creative_asset_types
  add column aspect_ratio text not null default 'auto';

comment on column public.campaign_creative_asset_types.aspect_ratio is
  'Canvas shape this Asset type is composed for. Mapped to the nearest shape each image provider supports; ''auto'' lets the provider decide.';

-- The set mirrors lib/openrouter/models.ts ImageAspectRatioId. Anything outside
-- it would be silently discarded at the provider boundary, so it is refused
-- here where the mistake is visible.
alter table public.campaign_creative_asset_types
  add constraint campaign_creative_asset_types_aspect_ratio_check check (
    aspect_ratio in (
      'auto',
      '1:1', '1:2', '2:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4',
      '9:16', '16:9', '9:19.5', '19.5:9', '9:20', '20:9', '9:21', '21:9',
      '1:4', '1:8', '4:1', '8:1'
    )
  );

-- Text Asset types keep 'auto': they have no canvas.
update public.campaign_creative_asset_types
set aspect_ratio = case key
  -- Wide by nature: a reference wall, the master campaign image, film frames.
  when 'MOODBOARD' then '16:9'
  when 'KEY_VISUAL' then '16:9'
  when 'STORYBOARD' then '16:9'
  when 'MOTION_DESIGN' then '16:9'
  when 'CGI_3D' then '16:9'
  -- Tall by nature: screens people hold and scroll.
  when 'UX_UI' then '9:16'
  when 'LANDING_PAGE' then '9:16'
  -- Print and illustration are composed portrait more often than not.
  when 'GRAPHIC_DESIGN' then '4:5'
  when 'ILLUSTRATION' then '4:5'
  -- Social cuts default to the square that crops cleanly in both directions.
  when 'DIGITAL_ASSETS' then '1:1'
  else aspect_ratio
end
where kind = 'IMAGE';
