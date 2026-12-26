-- Published Strategy versions are immutable. Direction work may continue in an
-- open change set without changing the Strategy currently consumed downstream.
alter table public.campaign_creative_foundation_snapshots
  add column if not exists is_current boolean not null default false;

with ranked_ready_snapshots as (
  select id,
    row_number() over (
      partition by creative_brief_id
      order by version_number desc, created_at desc, id desc
    ) as rank
  from public.campaign_creative_foundation_snapshots
  where status = 'READY'
)
update public.campaign_creative_foundation_snapshots as snapshot
set is_current = ranked.rank = 1
from ranked_ready_snapshots as ranked
where snapshot.id = ranked.id;

drop index if exists public.campaign_creative_foundation_snapshots_one_ready_idx;
create unique index if not exists campaign_creative_foundation_snapshots_one_current_idx
  on public.campaign_creative_foundation_snapshots (creative_brief_id)
  where is_current;

alter table public.campaign_creative_foundation_snapshots
  drop constraint if exists campaign_creative_foundation_snapshots_current_ready_check;
alter table public.campaign_creative_foundation_snapshots
  add constraint campaign_creative_foundation_snapshots_current_ready_check
  check (not is_current or status = 'READY');

create or replace function public.set_current_campaign_creative_foundation_snapshot()
returns trigger language plpgsql security invoker set search_path = pg_catalog, public as $$
begin
  if new.status = 'READY' and new.is_current = false then
    new.is_current := true;
  end if;
  if new.is_current then
    update public.campaign_creative_foundation_snapshots
    set is_current = false
    where creative_brief_id = new.creative_brief_id and is_current;
  end if;
  return new;
end; $$;

drop trigger if exists campaign_creative_foundation_snapshots_set_current
  on public.campaign_creative_foundation_snapshots;
create trigger campaign_creative_foundation_snapshots_set_current
before insert on public.campaign_creative_foundation_snapshots
for each row execute function public.set_current_campaign_creative_foundation_snapshot();

alter table public.campaign_creative_directions
  add column if not exists revised_from_direction_id uuid
  references public.campaign_creative_directions(id) on delete set null;

create table if not exists public.campaign_creative_strategy_change_sets (
  id uuid primary key default gen_random_uuid(),
  campaign_pilot_id uuid not null references public.campaign_pilots(id) on delete cascade,
  creative_brief_id uuid not null references public.campaign_creative_briefs(id) on delete cascade,
  base_snapshot_id uuid not null references public.campaign_creative_foundation_snapshots(id) on delete restrict,
  base_snapshot_hash text not null,
  state text not null default 'OPEN'
    check (state in ('OPEN', 'PUBLISHED', 'DISCARDED', 'SUPERSEDED')),
  created_by uuid not null references public.users_profile(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_snapshot_id uuid references public.campaign_creative_foundation_snapshots(id) on delete restrict,
  published_by uuid references public.users_profile(id) on delete restrict,
  published_at timestamptz
);

create unique index if not exists campaign_creative_strategy_change_sets_one_open_idx
  on public.campaign_creative_strategy_change_sets (creative_brief_id)
  where state = 'OPEN';

create table if not exists public.campaign_creative_strategy_change_items (
  id uuid primary key default gen_random_uuid(),
  change_set_id uuid not null references public.campaign_creative_strategy_change_sets(id) on delete cascade,
  section_key text not null check (section_key in (
    'BIG_IDEA', 'CAMPAIGN_THEME', 'BRAND_NARRATIVE', 'STORYTELLING',
    'MESSAGING_HIERARCHY', 'CREATIVE_TERRITORIES'
  )),
  baseline_snapshot_item_id uuid not null references public.campaign_creative_foundation_snapshot_items(id) on delete restrict,
  baseline_content_hash text not null,
  proposed_direction_id uuid not null references public.campaign_creative_directions(id) on delete restrict,
  proposed_content_hash text not null,
  created_by uuid not null references public.users_profile(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (change_set_id, section_key)
);

alter table public.campaign_creative_strategy_change_sets enable row level security;
alter table public.campaign_creative_strategy_change_sets force row level security;
alter table public.campaign_creative_strategy_change_items enable row level security;
alter table public.campaign_creative_strategy_change_items force row level security;
revoke all on public.campaign_creative_strategy_change_sets from public, anon, authenticated;
revoke all on public.campaign_creative_strategy_change_items from public, anon, authenticated;
grant select, insert, update, delete on public.campaign_creative_strategy_change_sets to service_role;
grant select, insert, update, delete on public.campaign_creative_strategy_change_items to service_role;

create or replace function public.upsert_campaign_creative_strategy_change_item_atomic(
  p_campaign_pilot_id uuid,
  p_creative_brief_id uuid,
  p_base_snapshot_id uuid,
  p_base_snapshot_hash text,
  p_section_key text,
  p_proposed_direction_id uuid,
  p_proposed_content_hash text,
  p_created_by uuid
)
returns table (change_set_id uuid, change_item_id uuid)
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_change_set_id uuid;
  v_item_id uuid;
  v_baseline_item_id uuid;
  v_baseline_hash text;
begin
  if p_section_key not in ('BIG_IDEA','CAMPAIGN_THEME','BRAND_NARRATIVE','STORYTELLING','MESSAGING_HIERARCHY','CREATIVE_TERRITORIES') then
    raise exception using errcode = '22023', message = 'Unknown Strategy section.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_creative_brief_id::text, 0));
  perform 1 from public.campaign_creative_foundation_snapshots
    where id = p_base_snapshot_id and creative_brief_id = p_creative_brief_id
      and campaign_pilot_id = p_campaign_pilot_id and is_current
      and status = 'READY' and snapshot_hash = p_base_snapshot_hash
    for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'STRATEGY_UPDATE_CONFLICT';
  end if;
  select id, content_hash into v_baseline_item_id, v_baseline_hash
  from public.campaign_creative_foundation_snapshot_items
  where foundation_snapshot_id = p_base_snapshot_id and section_key = p_section_key;
  if v_baseline_item_id is null then
    raise exception using errcode = '23514', message = 'Strategy baseline is incomplete.';
  end if;
  perform 1 from public.campaign_creative_directions
  where id = p_proposed_direction_id and creative_brief_id = p_creative_brief_id
    and section_key = p_section_key
    and public.campaign_creative_direction_content_hash(title, content) = p_proposed_content_hash;
  if not found then
    raise exception using errcode = '23514', message = 'Strategy proposal provenance is incomplete.';
  end if;
  insert into public.campaign_creative_strategy_change_sets (
    campaign_pilot_id, creative_brief_id, base_snapshot_id, base_snapshot_hash, created_by
  ) values (
    p_campaign_pilot_id, p_creative_brief_id, p_base_snapshot_id, p_base_snapshot_hash, p_created_by
  ) on conflict (creative_brief_id) where state = 'OPEN'
  do update set updated_at = now()
  returning id into v_change_set_id;
  insert into public.campaign_creative_strategy_change_items (
    change_set_id, section_key, baseline_snapshot_item_id, baseline_content_hash,
    proposed_direction_id, proposed_content_hash, created_by
  ) values (
    v_change_set_id, p_section_key, v_baseline_item_id, v_baseline_hash,
    p_proposed_direction_id, p_proposed_content_hash, p_created_by
  ) on conflict (change_set_id, section_key) do update set
    proposed_direction_id = excluded.proposed_direction_id,
    proposed_content_hash = excluded.proposed_content_hash,
    created_by = excluded.created_by,
    updated_at = now()
  returning id into v_item_id;
  return query select v_change_set_id, v_item_id;
end; $$;

create or replace function public.discard_campaign_creative_strategy_change_set_atomic(
  p_change_set_id uuid, p_discarded_by uuid
) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  update public.campaign_creative_strategy_change_sets
  set state = 'DISCARDED', updated_at = now()
  where id = p_change_set_id and state = 'OPEN';
  if not found then raise exception using errcode = 'P0002', message = 'Open Strategy update was not found.'; end if;
end; $$;

create or replace function public.publish_campaign_creative_strategy_change_set_atomic(
  p_change_set_id uuid,
  p_expected_base_snapshot_hash text,
  p_published_by uuid
)
returns table (foundation_snapshot_id uuid, snapshot_version integer, snapshot_hash text)
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_set public.campaign_creative_strategy_change_sets%rowtype;
  v_base public.campaign_creative_foundation_snapshots%rowtype;
  v_snapshot_id uuid;
  v_version integer;
  v_payload jsonb;
  v_hash text;
  v_item_count integer;
begin
  select * into v_set from public.campaign_creative_strategy_change_sets
  where id = p_change_set_id and state = 'OPEN' for update;
  if v_set.id is null then raise exception using errcode = 'P0002', message = 'Open Strategy update was not found.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_set.creative_brief_id::text, 0));
  select * into v_base from public.campaign_creative_foundation_snapshots
  where id = v_set.base_snapshot_id for update;
  if v_base.id is null or not v_base.is_current or v_base.status <> 'READY'
     or v_base.snapshot_hash <> p_expected_base_snapshot_hash
     or v_set.base_snapshot_hash <> p_expected_base_snapshot_hash then
    raise exception using errcode = 'P0001', message = 'STRATEGY_UPDATE_CONFLICT';
  end if;

  -- Every candidate must retain the active Strategy provenance and pass the
  -- same existing readiness contract used to publish the initial Strategy.
  perform 1 from public.campaign_creative_strategy_change_items as item
  join public.campaign_creative_directions as direction on direction.id = item.proposed_direction_id
  join public.campaign_creative_direction_readiness as readiness
    on readiness.creative_brief_id = direction.creative_brief_id
   and readiness.section_key = direction.section_key
   and readiness.direction_id = direction.id
  where item.change_set_id = v_set.id
    and readiness.readiness_state = 'READY_FOR_VISUAL_DEVELOPMENT'
    and readiness.direction_content_hash = item.proposed_content_hash;
  get diagnostics v_item_count = row_count;
  if v_item_count <> (select count(*) from public.campaign_creative_strategy_change_items where change_set_id = v_set.id) then
    raise exception using errcode = '23514', message = 'Every proposed Strategy update requires current human readiness.';
  end if;

  select jsonb_build_object(
    'contract_version', 'strategy-update-v1',
    'base_snapshot_hash', v_base.snapshot_hash,
    'items', jsonb_agg(jsonb_build_object(
      'section_key', base_item.section_key,
      'direction_id', coalesce(change_item.proposed_direction_id, base_item.direction_id),
      'content_hash', coalesce(change_item.proposed_content_hash, base_item.content_hash)
    ) order by base_item.section_key)
  ) into v_payload
  from public.campaign_creative_foundation_snapshot_items as base_item
  left join public.campaign_creative_strategy_change_items as change_item
    on change_item.change_set_id = v_set.id and change_item.section_key = base_item.section_key
  where base_item.foundation_snapshot_id = v_base.id;
  if jsonb_array_length(v_payload -> 'items') <> 6 then
    raise exception using errcode = '23514', message = 'Strategy baseline is incomplete.';
  end if;
  v_hash := encode(extensions.digest(v_payload::text, 'sha256'), 'hex');
  select coalesce(max(version_number), 0) + 1 into v_version
  from public.campaign_creative_foundation_snapshots where creative_brief_id = v_set.creative_brief_id;
  update public.campaign_creative_foundation_snapshots set is_current = false
  where creative_brief_id = v_set.creative_brief_id and is_current;
  insert into public.campaign_creative_foundation_snapshots (
    campaign_pilot_id, creative_brief_id, brain_build_id, brain_vector_store_id,
    brain_input_versions, rule_version, rule_content_hash, version_number,
    snapshot_hash, status, is_current, created_by
  ) select campaign_pilot_id, creative_brief_id, brain_build_id, brain_vector_store_id,
    brain_input_versions, rule_version, rule_content_hash, v_version, v_hash,
    'READY', true, p_published_by
  from public.campaign_creative_foundation_snapshots where id = v_base.id
  returning id into v_snapshot_id;
  insert into public.campaign_creative_foundation_snapshot_items (
    foundation_snapshot_id, section_key, direction_id, readiness_id, title_snapshot,
    content_snapshot, content_hash, origin, development_state, source_message_id,
    agent_run_id, evidence_refs, ready_by, ready_at, rule_version, rule_content_hash,
    prompt_id, prompt_version, model
  ) select v_snapshot_id, base_item.section_key,
    coalesce(change_item.proposed_direction_id, base_item.direction_id),
    coalesce(readiness.id, base_item.readiness_id),
    coalesce(direction.title, base_item.title_snapshot),
    coalesce(direction.content, base_item.content_snapshot),
    coalesce(change_item.proposed_content_hash, base_item.content_hash),
    coalesce(direction.origin, base_item.origin),
    coalesce(direction.development_state, base_item.development_state),
    coalesce(direction.source_message_id, base_item.source_message_id),
    base_item.agent_run_id, base_item.evidence_refs,
    coalesce(readiness.ready_by, base_item.ready_by), coalesce(readiness.ready_at, base_item.ready_at),
    coalesce(readiness.rule_version, base_item.rule_version), coalesce(readiness.rule_content_hash, base_item.rule_content_hash),
    base_item.prompt_id, base_item.prompt_version, base_item.model
  from public.campaign_creative_foundation_snapshot_items as base_item
  left join public.campaign_creative_strategy_change_items as change_item
    on change_item.change_set_id = v_set.id and change_item.section_key = base_item.section_key
  left join public.campaign_creative_directions as direction on direction.id = change_item.proposed_direction_id
  left join public.campaign_creative_direction_readiness as readiness on readiness.direction_id = change_item.proposed_direction_id
  where base_item.foundation_snapshot_id = v_base.id;
  -- Keep the legacy selected-direction projection aligned for screens running
  -- before the approval-column migration. The immutable snapshot remains the
  -- source of truth for every downstream phase.
  update public.campaign_creative_directions as direction
  set is_selected = false
  where direction.creative_brief_id = v_set.creative_brief_id
    and direction.section_key in (
      select section_key from public.campaign_creative_strategy_change_items
      where change_set_id = v_set.id
    )
    and direction.is_selected;
  update public.campaign_creative_directions as direction
  set is_selected = true, development_state = 'REFINED'
  from public.campaign_creative_strategy_change_items as item
  where item.change_set_id = v_set.id
    and direction.id = item.proposed_direction_id;
  update public.campaign_creative_strategy_change_sets
  set state = 'PUBLISHED', published_snapshot_id = v_snapshot_id,
      published_by = p_published_by, published_at = now(), updated_at = now()
  where id = v_set.id;
  return query select v_snapshot_id, v_version, v_hash;
end; $$;

-- Candidate Direction work must not invalidate the published Strategy. Hard
-- Campaign Brain and rule dependency invalidators continue to stale is_current.
create or replace function public.invalidate_campaign_creative_foundation_direction_dependency()
returns trigger language plpgsql security invoker set search_path = pg_catalog, public as $$
begin
  if old.title is distinct from new.title or old.content is distinct from new.content
     or old.section_key is distinct from new.section_key or old.origin is distinct from new.origin
     or old.source_message_id is distinct from new.source_message_id
     or old.development_state is distinct from new.development_state
     or old.is_selected is distinct from new.is_selected then
    update public.campaign_creative_direction_readiness
    set readiness_state = 'STALE', stale_at = now(),
        stale_reason = 'A selected Creative Direction dependency changed.'
    where direction_id = old.id and readiness_state = 'READY_FOR_VISUAL_DEVELOPMENT';
  end if;
  return new;
end; $$;

create or replace function public.invalidate_campaign_creative_foundation_readiness_dependency()
returns trigger language plpgsql security invoker set search_path = pg_catalog, public as $$
begin
  -- Snapshot items preserve the readiness evidence present at publication.
  return new;
end; $$;

create or replace function public.stale_campaign_creative_foundation_for_campaign(
  p_campaign_pilot_id uuid, p_reason text
) returns void
language plpgsql security invoker set search_path = pg_catalog, public as $$
declare v_brain_build_id uuid; v_brain_vector_store_id text; v_rule_version text; v_rule_content_hash text;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_campaign_pilot_id::text, 0));
  select brain_build_id, vector_store_id into v_brain_build_id, v_brain_vector_store_id
    from public.get_current_applicable_campaign_brain_build(p_campaign_pilot_id);
  select version, content_hash into v_rule_version, v_rule_content_hash
    from public.campaign_creative_foundation_rule_versions where is_current;
  update public.campaign_creative_direction_readiness as readiness
  set readiness_state = 'STALE', stale_at = now(), stale_reason = p_reason
  from public.campaign_creative_briefs as brief
  where readiness.creative_brief_id = brief.id and brief.campaign_pilot_id = p_campaign_pilot_id
    and readiness.readiness_state = 'READY_FOR_VISUAL_DEVELOPMENT'
    and (v_brain_build_id is null or readiness.brain_build_id <> v_brain_build_id
      or readiness.brain_vector_store_id <> v_brain_vector_store_id or v_rule_version is null
      or readiness.rule_version <> v_rule_version or readiness.rule_content_hash <> v_rule_content_hash);
  update public.campaign_creative_foundation_snapshots as snapshot
  set status = 'STALE', stale_at = now(), stale_reason = p_reason
  where snapshot.campaign_pilot_id = p_campaign_pilot_id and snapshot.is_current and snapshot.status = 'READY'
    and (v_brain_build_id is null or snapshot.brain_build_id <> v_brain_build_id
      or snapshot.brain_vector_store_id <> v_brain_vector_store_id or v_rule_version is null
      or snapshot.rule_version <> v_rule_version or snapshot.rule_content_hash <> v_rule_content_hash);
end; $$;

revoke all on function public.upsert_campaign_creative_strategy_change_item_atomic(uuid,uuid,uuid,text,text,uuid,text,uuid) from public, anon, authenticated;
revoke all on function public.discard_campaign_creative_strategy_change_set_atomic(uuid,uuid) from public, anon, authenticated;
revoke all on function public.publish_campaign_creative_strategy_change_set_atomic(uuid,text,uuid) from public, anon, authenticated;
grant execute on function public.upsert_campaign_creative_strategy_change_item_atomic(uuid,uuid,uuid,text,text,uuid,text,uuid) to service_role;
grant execute on function public.discard_campaign_creative_strategy_change_set_atomic(uuid,uuid) to service_role;
grant execute on function public.publish_campaign_creative_strategy_change_set_atomic(uuid,text,uuid) to service_role;
