-- Official brand patterns are a library of files, not a single replacement
-- slot. Existing brands.pattern_path values are copied into the library so
-- current one-file patterns keep working until the admin publishes more.

create table if not exists public.brand_pattern_assets (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  name text not null,
  image_path text not null,
  prompt_hint text,
  trigger_terms text[] not null default '{}'::text[],
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint brand_pattern_assets_name_not_blank
    check (length(btrim(name)) between 1 and 120),
  constraint brand_pattern_assets_prompt_hint_length
    check (prompt_hint is null or length(prompt_hint) <= 500),
  constraint brand_pattern_assets_trigger_terms_limit
    check (cardinality(trigger_terms) <= 20)
);

create index if not exists idx_brand_pattern_assets_brand_active
  on public.brand_pattern_assets (brand_id, is_active, created_at desc);

alter table public.brand_pattern_assets enable row level security;
alter table public.brand_pattern_assets force row level security;

revoke all on table public.brand_pattern_assets from anon, authenticated;
grant all on table public.brand_pattern_assets to service_role;

insert into public.brand_pattern_assets (
  brand_id,
  name,
  image_path,
  is_active
)
select
  brands.id,
  'pattern',
  brands.pattern_path,
  true
from public.brands
where brands.pattern_path is not null
  and length(btrim(brands.pattern_path)) > 0
  and not exists (
    select 1
    from public.brand_pattern_assets existing
    where existing.brand_id = brands.id
      and existing.image_path = brands.pattern_path
  );

notify pgrst, 'reload schema';
