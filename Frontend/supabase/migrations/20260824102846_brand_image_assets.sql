-- Brand Brain image references: one optional pattern per brand and a
-- searchable library of product packshots. Logos continue to use the existing
-- brand-icons bucket because they are also rendered in the application shell.

alter table public.brands
  add column if not exists pattern_path text;

create table if not exists public.brand_product_assets (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  name text not null,
  sku text,
  image_path text not null,
  prompt_hint text,
  trigger_terms text[] not null default '{}'::text[],
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint brand_product_assets_name_not_blank
    check (length(btrim(name)) between 1 and 120),
  constraint brand_product_assets_sku_not_blank
    check (sku is null or length(btrim(sku)) between 1 and 80),
  constraint brand_product_assets_prompt_hint_length
    check (prompt_hint is null or length(prompt_hint) <= 500),
  constraint brand_product_assets_trigger_terms_limit
    check (cardinality(trigger_terms) <= 20)
);

create index if not exists idx_brand_product_assets_brand_active
  on public.brand_product_assets (brand_id, is_active, created_at desc);

create unique index if not exists uq_brand_product_assets_brand_sku
  on public.brand_product_assets (brand_id, lower(sku))
  where sku is not null;

alter table public.brand_product_assets enable row level security;
alter table public.brand_product_assets force row level security;

revoke all on table public.brand_product_assets from anon, authenticated;
grant all on table public.brand_product_assets to service_role;

-- Private: all reads and writes happen in authenticated server code through
-- the service role. Limiting the bucket to validated PNG files keeps the image
-- reference contract consistent across OpenAI and OpenRouter.
insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'brand-image-assets',
  'brand-image-assets',
  false,
  6291456,
  array['image/png']::text[]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

notify pgrst, 'reload schema';
