-- Preserve a high-resolution logo for image generation while continuing to
-- serve a small optimized derivative in the customer application shell.
alter table public.brands
  add column if not exists logo_source_path text;

-- Characters/mascots are prompt-selected references, parallel to products but
-- without product-only concepts such as SKU.
create table if not exists public.brand_character_assets (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  name text not null,
  image_path text not null,
  prompt_hint text,
  trigger_terms text[] not null default '{}'::text[],
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint brand_character_assets_name_not_blank
    check (length(btrim(name)) between 1 and 120),
  constraint brand_character_assets_prompt_hint_length
    check (prompt_hint is null or length(prompt_hint) <= 500),
  constraint brand_character_assets_trigger_terms_limit
    check (cardinality(trigger_terms) <= 20)
);

create index if not exists idx_brand_character_assets_brand_active
  on public.brand_character_assets (brand_id, is_active, created_at desc);

alter table public.brand_character_assets enable row level security;
alter table public.brand_character_assets force row level security;

revoke all on table public.brand_character_assets from anon, authenticated;
grant all on table public.brand_character_assets to service_role;

-- High-resolution logo masters may be larger than patterns/products. The app
-- still validates each asset class more narrowly before upload.
update storage.buckets
set file_size_limit = 12582912
where id = 'brand-image-assets';

notify pgrst, 'reload schema';
