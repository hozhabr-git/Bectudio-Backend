-- Generated media is paged from agent_runs output paths. Pins float to the
-- top of that list and stay there across pages.

create table if not exists public.agent_generated_media_pins (
  brand_id uuid not null references public.brands(id) on delete cascade,
  agent_id uuid not null references public.agents(id) on delete cascade,
  storage_path text not null,
  pinned_by uuid references public.users_profile(id) on delete set null,
  pinned_at timestamptz not null default now(),
  primary key (brand_id, agent_id, storage_path),
  constraint agent_generated_media_pins_path_length
    check (char_length(storage_path) between 1 and 300)
);

alter table public.agent_generated_media_pins enable row level security;
alter table public.agent_generated_media_pins force row level security;

create index if not exists agent_generated_media_pins_agent_idx
  on public.agent_generated_media_pins (brand_id, agent_id, pinned_at desc);

create or replace function public.list_agent_generated_media(
  p_brand_id uuid,
  p_agent_id uuid,
  p_limit integer,
  p_offset integer
)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  with bounds as (
    select
      least(greatest(coalesce(p_limit, 6), 1), 24) as lim,
      greatest(coalesce(p_offset, 0), 0) as off
  ),
  media as (
    select
      run.id as run_id,
      run.created_at,
      'image'::text as media_type,
      path.value as storage_path,
      path.ordinality::integer as ordinal
    from public.agent_runs as run
    cross join lateral jsonb_array_elements_text(
      case
        when jsonb_typeof(run.output -> 'image_paths') = 'array'
          then run.output -> 'image_paths'
        else '[]'::jsonb
      end
    ) with ordinality as path(value, ordinality)
    where run.brand_id = p_brand_id
      and run.agent_id = p_agent_id
      and path.value <> ''
    union all
    select
      run.id,
      run.created_at,
      'video'::text,
      path.value,
      path.ordinality::integer
    from public.agent_runs as run
    cross join lateral jsonb_array_elements_text(
      case
        when jsonb_typeof(run.output -> 'video_paths') = 'array'
          then run.output -> 'video_paths'
        else '[]'::jsonb
      end
    ) with ordinality as path(value, ordinality)
    where run.brand_id = p_brand_id
      and run.agent_id = p_agent_id
      and path.value <> ''
  ),
  ranked as (
    select
      media.run_id,
      media.storage_path,
      media.media_type,
      media.created_at,
      (pin.storage_path is not null) as pinned,
      row_number() over (
        order by
          (pin.storage_path is not null) desc,
          pin.pinned_at desc nulls last,
          media.created_at desc,
          media.ordinal asc
      ) as sort_rank
    from media
    left join public.agent_generated_media_pins as pin
      on pin.brand_id = p_brand_id
     and pin.agent_id = p_agent_id
     and pin.storage_path = media.storage_path
  ),
  paged as (
    select ranked.*
    from ranked
    cross join bounds
    order by ranked.sort_rank
    limit (select lim from bounds)
    offset (select off from bounds)
  )
  select jsonb_build_object(
    'total', (select count(*) from ranked),
    'items', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'run_id', paged.run_id,
            'storage_path', paged.storage_path,
            'media_type', paged.media_type,
            'created_at', paged.created_at,
            'pinned', paged.pinned
          )
          order by paged.sort_rank
        )
        from paged
      ),
      '[]'::jsonb
    )
  );
$$;

revoke all on function public.list_agent_generated_media(uuid, uuid, integer, integer)
  from public;
grant execute on function public.list_agent_generated_media(uuid, uuid, integer, integer)
  to service_role;

notify pgrst, 'reload schema';
