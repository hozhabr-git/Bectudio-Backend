-- VIP and general skill history belongs to the brand member who created it.
-- p_user_id null keeps the previous brand-wide listing for older callers.

drop function if exists public.list_agent_generated_media(uuid, uuid, integer, integer);

create or replace function public.list_agent_generated_media(
  p_brand_id uuid,
  p_agent_id uuid,
  p_limit integer,
  p_offset integer,
  p_user_id uuid default null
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
      path.ordinality::integer as ordinal,
      nullif(
        trim(coalesce(run.output ->> 'image_prompt', run.output ->> 'video_prompt')),
        ''
      ) as generation_prompt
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
      and (p_user_id is null or run.user_id = p_user_id)
      and path.value <> ''
    union all
    select
      run.id,
      run.created_at,
      'video'::text,
      path.value,
      path.ordinality::integer,
      nullif(
        trim(coalesce(run.output ->> 'image_prompt', run.output ->> 'video_prompt')),
        ''
      )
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
      and (p_user_id is null or run.user_id = p_user_id)
      and path.value <> ''
  ),
  ranked as (
    select
      media.run_id,
      media.storage_path,
      media.media_type,
      media.created_at,
      media.generation_prompt,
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
            'pinned', paged.pinned,
            'generation_prompt', paged.generation_prompt
          )
          order by paged.sort_rank
        )
        from paged
      ),
      '[]'::jsonb
    )
  )
  from bounds;
$$;

revoke all on function public.list_agent_generated_media(uuid, uuid, integer, integer, uuid)
  from public;
grant execute on function public.list_agent_generated_media(uuid, uuid, integer, integer, uuid)
  to service_role;

notify pgrst, 'reload schema';
