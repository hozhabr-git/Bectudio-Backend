-- Persist independent Creative Directions without changing Campaign Brain,
-- Creative Brief approval, or the existing Brainstormer/Evaluator contracts.

create table public.campaign_creative_directions (
  id uuid primary key default gen_random_uuid(),
  creative_brief_id uuid not null references public.campaign_creative_briefs(id) on delete cascade,
  section_key text not null,
  title text,
  content text not null,
  origin text not null,
  source_message_id uuid references public.campaign_creative_messages(id) on delete set null,
  development_state text not null,
  is_selected boolean not null default false,
  created_by uuid references public.users_profile(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaign_creative_directions_section_check check (section_key in (
    'BIG_IDEA','CREATIVE_PLATFORM','CAMPAIGN_THEME','BRAND_NARRATIVE','STORYTELLING',
    'MESSAGING_HIERARCHY','CREATIVE_TERRITORIES','KEY_VISUAL_DIRECTION','TONE_ADAPTATION'
  )),
  constraint campaign_creative_directions_title_not_blank check (
    title is null or btrim(title) <> ''
  ),
  constraint campaign_creative_directions_content_not_blank check (btrim(content) <> ''),
  constraint campaign_creative_directions_origin_check check (origin in ('USER','COPILOT','LEGACY')),
  constraint campaign_creative_directions_development_state_check check (
    development_state in ('EXPLORED','REFINED')
  ),
  constraint campaign_creative_directions_source_message_key unique (source_message_id),
  constraint campaign_creative_directions_creator_check check (
    origin = 'LEGACY' or created_by is not null
  )
);

create unique index campaign_creative_directions_selected_section_key
  on public.campaign_creative_directions (creative_brief_id, section_key)
  where is_selected = true;

create index campaign_creative_directions_brief_section_updated_idx
  on public.campaign_creative_directions (creative_brief_id, section_key, updated_at desc);

alter table public.campaign_creative_evaluations
  add column creative_direction_id uuid
  references public.campaign_creative_directions(id) on delete set null;

create index campaign_creative_evaluations_direction_created_idx
  on public.campaign_creative_evaluations (creative_direction_id, created_at desc)
  where creative_direction_id is not null;

-- Keep the existing section content as the selected-direction compatibility
-- projection. The anti-join makes this backfill safe if it is retried inside
-- the migration transaction.
insert into public.campaign_creative_directions (
  creative_brief_id,
  section_key,
  title,
  content,
  origin,
  source_message_id,
  development_state,
  is_selected,
  created_by,
  created_at,
  updated_at
)
select
  section.creative_brief_id,
  section.section_key,
  null,
  section.content,
  'LEGACY',
  null,
  'REFINED',
  true,
  null,
  section.created_at,
  section.updated_at
from public.campaign_creative_brief_sections as section
where btrim(section.content) <> ''
  and not exists (
    select 1
    from public.campaign_creative_directions as direction
    where direction.creative_brief_id = section.creative_brief_id
      and direction.section_key = section.section_key
      and direction.origin = 'LEGACY'
      and direction.content = section.content
  );

alter table public.campaign_creative_directions enable row level security;
alter table public.campaign_creative_directions force row level security;

revoke all privileges on table public.campaign_creative_directions
from public, anon, authenticated, authenticator, service_role;

grant select, insert, update on table public.campaign_creative_directions
to service_role;

create or replace function public.select_campaign_creative_direction_atomic(
  p_creative_brief_id uuid,
  p_section_key text,
  p_direction_id uuid
)
returns uuid
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_direction public.campaign_creative_directions%rowtype;
  v_selected public.campaign_creative_directions%rowtype;
  v_now timestamptz := now();
begin
  if p_creative_brief_id is null or p_section_key is null then
    raise exception using errcode = '22023', message = 'Creative Direction selection is incomplete.';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(p_creative_brief_id::text || ':' || p_section_key, 0)
  );

  perform 1
  from public.campaign_creative_brief_sections as section
  where section.creative_brief_id = p_creative_brief_id
    and section.section_key = p_section_key
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Creative Direction section not found.';
  end if;

  select direction.* into v_selected
  from public.campaign_creative_directions as direction
  where direction.creative_brief_id = p_creative_brief_id
    and direction.section_key = p_section_key
    and direction.is_selected = true
  for update;

  if p_direction_id is null then
    update public.campaign_creative_directions as direction
    set is_selected = false,
        updated_at = v_now
    where direction.creative_brief_id = p_creative_brief_id
      and direction.section_key = p_section_key
      and direction.is_selected = true;

    if v_selected.id is not null then
      update public.campaign_creative_brief_sections as section
      set content = '',
          updated_at = v_now
      where section.creative_brief_id = p_creative_brief_id
        and section.section_key = p_section_key
        and section.content = v_selected.content;
    end if;

    return null;
  end if;

  select direction.* into v_direction
  from public.campaign_creative_directions as direction
  where direction.id = p_direction_id
    and direction.creative_brief_id = p_creative_brief_id
    and direction.section_key = p_section_key
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Creative Direction not found.';
  end if;

  update public.campaign_creative_directions as direction
  set is_selected = false,
      updated_at = v_now
  where direction.creative_brief_id = p_creative_brief_id
    and direction.section_key = p_section_key
    and direction.is_selected = true
    and direction.id <> v_direction.id;

  update public.campaign_creative_directions as direction
  set is_selected = true,
      updated_at = v_now
  where direction.id = v_direction.id
    and direction.is_selected = false;

  update public.campaign_creative_brief_sections as section
  set content = v_direction.content,
      updated_at = v_now
  where section.creative_brief_id = p_creative_brief_id
    and section.section_key = p_section_key
    and section.content is distinct from v_direction.content;

  return v_direction.id;
end;
$$;

create or replace function public.develop_campaign_creative_direction_atomic(
  p_creative_brief_id uuid,
  p_section_key text,
  p_assistant_message_id uuid,
  p_created_by uuid
)
returns uuid
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_message public.campaign_creative_messages%rowtype;
  v_direction_id uuid;
  v_now timestamptz := now();
begin
  if p_creative_brief_id is null or p_section_key is null
     or p_assistant_message_id is null or p_created_by is null then
    raise exception using errcode = '22023', message = 'Copilot direction metadata is incomplete.';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(p_creative_brief_id::text || ':' || p_section_key, 0)
  );

  perform 1
  from public.campaign_creative_brief_sections as section
  where section.creative_brief_id = p_creative_brief_id
    and section.section_key = p_section_key
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Creative Direction section not found.';
  end if;

  select message.* into v_message
  from public.campaign_creative_messages as message
  join public.campaign_creative_threads as thread on thread.id = message.thread_id
  where message.id = p_assistant_message_id
    and message.role = 'ASSISTANT'
    and thread.creative_brief_id = p_creative_brief_id
    and thread.section_key = p_section_key
  for update of message;
  if not found then
    raise exception using errcode = 'P0002', message = 'Copilot direction source not found.';
  end if;

  if not exists (
    select 1 from public.users_profile as profile where profile.id = p_created_by
  ) then
    raise exception using errcode = 'P0002', message = 'Creative Direction author not found.';
  end if;

  insert into public.campaign_creative_directions (
    creative_brief_id,
    section_key,
    content,
    origin,
    source_message_id,
    development_state,
    is_selected,
    created_by,
    updated_at
  ) values (
    p_creative_brief_id,
    p_section_key,
    v_message.content,
    'COPILOT',
    v_message.id,
    'EXPLORED',
    false,
    p_created_by,
    v_now
  )
  on conflict (source_message_id) do update
  set updated_at = excluded.updated_at
  where campaign_creative_directions.creative_brief_id = excluded.creative_brief_id
    and campaign_creative_directions.section_key = excluded.section_key
    and campaign_creative_directions.origin = 'COPILOT'
  returning id into v_direction_id;

  if v_direction_id is null then
    raise exception using errcode = '23505', message = 'Copilot direction source is already in use.';
  end if;

  update public.campaign_creative_directions as direction
  set is_selected = false,
      updated_at = v_now
  where direction.creative_brief_id = p_creative_brief_id
    and direction.section_key = p_section_key
    and direction.is_selected = true
    and direction.id <> v_direction_id;

  update public.campaign_creative_directions as direction
  set is_selected = true,
      updated_at = v_now
  where direction.id = v_direction_id
    and direction.is_selected = false;

  update public.campaign_creative_brief_sections as section
  set content = v_message.content,
      updated_at = v_now
  where section.creative_brief_id = p_creative_brief_id
    and section.section_key = p_section_key
    and section.content is distinct from v_message.content;

  return v_direction_id;
end;
$$;

revoke all on function public.select_campaign_creative_direction_atomic(uuid, text, uuid)
from public, anon, authenticated, authenticator, service_role;
grant execute on function public.select_campaign_creative_direction_atomic(uuid, text, uuid)
to service_role;

revoke all on function public.develop_campaign_creative_direction_atomic(uuid, text, uuid, uuid)
from public, anon, authenticated, authenticator, service_role;
grant execute on function public.develop_campaign_creative_direction_atomic(uuid, text, uuid, uuid)
to service_role;

notify pgrst, 'reload schema';
