-- Keep edited execution Asset revisions recoverable without allowing an
-- unevaluated candidate to replace the last evaluated/current version.

alter table public.campaign_execution_assets
  add column version_state text;

with ranked as (
  select
    asset.id,
    row_number() over (
      partition by asset.logical_asset_id
      order by asset.version desc, asset.created_at desc, asset.id desc
    ) as position
  from public.campaign_execution_assets as asset
)
update public.campaign_execution_assets as asset
set version_state = case when ranked.position = 1 then 'CURRENT' else 'HISTORICAL' end
from ranked
where ranked.id = asset.id;

alter table public.campaign_execution_assets
  alter column version_state set default 'CURRENT',
  alter column version_state set not null,
  add constraint campaign_execution_assets_version_state_check check (
    version_state in (
      'CURRENT', 'HISTORICAL', 'DRAFT_REVISION',
      'EVALUATION_PENDING', 'EVALUATION_FAILED'
    )
  );

create unique index campaign_execution_assets_one_current_version_idx
  on public.campaign_execution_assets (logical_asset_id)
  where version_state = 'CURRENT';

create unique index campaign_execution_assets_one_active_revision_idx
  on public.campaign_execution_assets (logical_asset_id)
  where version_state in (
    'DRAFT_REVISION', 'EVALUATION_PENDING', 'EVALUATION_FAILED'
  );

alter table public.campaign_execution_assets
  add constraint campaign_execution_assets_id_content_hash_key
  unique (id, content_hash);

alter table public.campaign_execution_asset_evaluations
  add column execution_asset_content_hash text;

update public.campaign_execution_asset_evaluations as evaluation
set execution_asset_content_hash = asset.content_hash
from public.campaign_execution_assets as asset
where asset.id = evaluation.execution_asset_id;

alter table public.campaign_execution_asset_evaluations
  alter column execution_asset_content_hash set not null,
  add constraint campaign_execution_asset_evaluations_content_hash_check check (
    execution_asset_content_hash ~ '^[0-9a-f]{64}$'
  ),
  add constraint campaign_execution_asset_evaluations_asset_hash_fk
    foreign key (execution_asset_id, execution_asset_content_hash)
    references public.campaign_execution_assets(id, content_hash)
    on delete cascade;

create or replace function public.enforce_campaign_execution_asset_version_state_transition()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if new.version_state is not distinct from old.version_state then
    return new;
  end if;

  if not (
    (old.version_state = 'CURRENT' and new.version_state = 'HISTORICAL')
    or (old.version_state = 'DRAFT_REVISION' and new.version_state in ('EVALUATION_PENDING', 'EVALUATION_FAILED', 'HISTORICAL'))
    or (old.version_state = 'EVALUATION_PENDING' and new.version_state in ('CURRENT', 'EVALUATION_FAILED'))
    or (old.version_state = 'EVALUATION_FAILED' and new.version_state in ('EVALUATION_PENDING', 'HISTORICAL'))
  ) then
    raise exception using errcode = '23514',
      message = 'Campaign execution Asset version state transition is invalid.';
  end if;

  return new;
end;
$$;

create trigger campaign_execution_assets_enforce_version_state_transition
before update on public.campaign_execution_assets
for each row execute function public.enforce_campaign_execution_asset_version_state_transition();

create or replace function public.prepare_campaign_execution_asset_version_state()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_parent public.campaign_execution_assets%rowtype;
begin
  if new.parent_asset_version_id is null then
    new.version_state := 'CURRENT';
    return new;
  end if;

  select * into v_parent
  from public.campaign_execution_assets
  where id = new.parent_asset_version_id
    and campaign_pilot_id = new.campaign_pilot_id
    and logical_asset_id = new.logical_asset_id
  for update;

  if not found
    or v_parent.lifecycle_state <> 'DRAFT'
    or v_parent.version_state not in ('CURRENT', 'EVALUATION_FAILED')
  then
    raise exception using errcode = '23514',
      message = 'Campaign execution Asset revision parent is not editable.';
  end if;

  if v_parent.version_state = 'EVALUATION_FAILED' then
    update public.campaign_execution_assets
    set version_state = 'HISTORICAL', updated_at = now()
    where id = v_parent.id;
  end if;

  new.version_state := 'DRAFT_REVISION';
  return new;
end;
$$;

create trigger campaign_execution_assets_prepare_version_state
before insert on public.campaign_execution_assets
for each row execute function public.prepare_campaign_execution_asset_version_state();

create or replace function public.begin_campaign_execution_asset_evaluation()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_asset public.campaign_execution_assets%rowtype;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.execution_asset_id::text, 0));

  if exists (
    select 1
    from public.campaign_execution_asset_runs as run
    where run.execution_asset_id = new.execution_asset_id
      and run.status = 'RUNNING'
  ) then
    raise exception using errcode = '40001',
      message = 'A Campaign execution Asset evaluation is already running.';
  end if;

  select * into v_asset
  from public.campaign_execution_assets
  where id = new.execution_asset_id
    and campaign_pilot_id = new.campaign_pilot_id
  for update;

  if not found or v_asset.lifecycle_state <> 'DRAFT' then
    raise exception using errcode = '23514',
      message = 'Campaign execution Asset is not available for evaluation.';
  end if;

  if v_asset.version_state in ('DRAFT_REVISION', 'EVALUATION_FAILED') then
    update public.campaign_execution_assets
    set version_state = 'EVALUATION_PENDING', updated_at = now()
    where id = v_asset.id
      and version_state = v_asset.version_state;
    if not found then
      raise exception using errcode = '40001',
        message = 'Campaign execution Asset revision changed before evaluation started.';
    end if;
  elsif v_asset.version_state <> 'CURRENT' then
    raise exception using errcode = '23514',
      message = 'Campaign execution Asset version is not available for evaluation.';
  end if;

  return new;
end;
$$;

create trigger campaign_execution_asset_runs_begin_evaluation
before insert on public.campaign_execution_asset_runs
for each row execute function public.begin_campaign_execution_asset_evaluation();

create or replace function public.bind_campaign_execution_asset_evaluation_hash()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_content_hash text;
begin
  select content_hash into v_content_hash
  from public.campaign_execution_assets
  where id = new.execution_asset_id
  for share;

  if v_content_hash is null then
    raise exception using errcode = 'P0002',
      message = 'Campaign execution Asset version was not found.';
  end if;

  if new.execution_asset_content_hash is null then
    new.execution_asset_content_hash := v_content_hash;
  elsif new.execution_asset_content_hash is distinct from v_content_hash then
    raise exception using errcode = '23514',
      message = 'Campaign execution Asset evaluation hash does not match its immutable version.';
  end if;

  return new;
end;
$$;

create trigger campaign_execution_asset_evaluations_bind_hash
before insert or update on public.campaign_execution_asset_evaluations
for each row execute function public.bind_campaign_execution_asset_evaluation_hash();

create or replace function public.promote_evaluated_campaign_execution_asset_revision()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_asset public.campaign_execution_assets%rowtype;
begin
  select * into v_asset
  from public.campaign_execution_assets
  where id = new.execution_asset_id
    and content_hash = new.execution_asset_content_hash
  for update;

  if not found then
    raise exception using errcode = '23514',
      message = 'Campaign execution Asset evaluation target could not be verified.';
  end if;

  if v_asset.version_state = 'CURRENT' then
    return new;
  end if;

  if v_asset.version_state <> 'EVALUATION_PENDING'
    or v_asset.lifecycle_state <> 'DRAFT'
  then
    raise exception using errcode = '23514',
      message = 'Only a pending Campaign execution Asset revision can be promoted.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_asset.logical_asset_id::text, 0));

  if exists (
    select 1
    from public.campaign_execution_assets as current_asset
    where current_asset.logical_asset_id = v_asset.logical_asset_id
      and current_asset.version_state = 'CURRENT'
      and current_asset.id <> v_asset.id
      and current_asset.lifecycle_state <> 'DRAFT'
  ) then
    raise exception using errcode = '23514',
      message = 'The current Campaign execution Asset changed before revision promotion.';
  end if;

  update public.campaign_execution_assets
  set version_state = 'HISTORICAL', updated_at = now()
  where logical_asset_id = v_asset.logical_asset_id
    and version_state = 'CURRENT'
    and id <> v_asset.id;

  update public.campaign_execution_assets
  set version_state = 'CURRENT', updated_at = now()
  where id = v_asset.id
    and version_state = 'EVALUATION_PENDING';

  if not found then
    raise exception using errcode = '40001',
      message = 'Campaign execution Asset revision changed before promotion completed.';
  end if;

  return new;
end;
$$;

create trigger campaign_execution_asset_evaluations_promote_revision
after insert on public.campaign_execution_asset_evaluations
for each row execute function public.promote_evaluated_campaign_execution_asset_revision();

revoke all on function public.enforce_campaign_execution_asset_version_state_transition()
from public, anon, authenticated, authenticator, service_role;
revoke all on function public.prepare_campaign_execution_asset_version_state()
from public, anon, authenticated, authenticator, service_role;
revoke all on function public.begin_campaign_execution_asset_evaluation()
from public, anon, authenticated, authenticator, service_role;
revoke all on function public.bind_campaign_execution_asset_evaluation_hash()
from public, anon, authenticated, authenticator, service_role;
revoke all on function public.promote_evaluated_campaign_execution_asset_revision()
from public, anon, authenticated, authenticator, service_role;

create or replace function public.fail_campaign_execution_asset_evaluation_atomic(
  p_run_id uuid,
  p_campaign_pilot_id uuid,
  p_execution_asset_id uuid,
  p_run_status text,
  p_block_code text,
  p_usage jsonb,
  p_provider_response_id text,
  p_sanitized_error text,
  p_mark_stale boolean
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_asset public.campaign_execution_assets%rowtype;
  v_run public.campaign_execution_asset_runs%rowtype;
begin
  if p_run_status not in ('FAILED', 'BLOCKED')
    or (p_run_status = 'BLOCKED' and nullif(btrim(p_block_code), '') is null)
    or (p_usage is not null and jsonb_typeof(p_usage) <> 'object')
    or nullif(btrim(p_sanitized_error), '') is null
  then
    raise exception using errcode = '22023',
      message = 'Campaign execution Asset evaluation failure is invalid.';
  end if;

  if p_run_id is not null then
    select * into v_run
    from public.campaign_execution_asset_runs
    where id = p_run_id
      and execution_asset_id = p_execution_asset_id
      and campaign_pilot_id = p_campaign_pilot_id
    for update;

    if not found or v_run.status <> 'RUNNING' then
      raise exception using errcode = '23514',
        message = 'Campaign execution Asset evaluation run is not active.';
    end if;
  end if;

  select * into v_asset
  from public.campaign_execution_assets
  where id = p_execution_asset_id
    and campaign_pilot_id = p_campaign_pilot_id
  for update;
  if not found then
    raise exception using errcode = 'P0002',
      message = 'Campaign execution Asset version was not found.';
  end if;

  if p_run_id is not null then
    update public.campaign_execution_asset_runs
    set status = p_run_status,
        block_code = case when p_run_status = 'BLOCKED' then p_block_code else null end,
        usage = p_usage,
        provider_response_id = p_provider_response_id,
        sanitized_error = left(p_sanitized_error, 500),
        completed_at = now()
    where id = p_run_id;
  end if;

  if v_asset.version_state in ('DRAFT_REVISION', 'EVALUATION_PENDING')
  then
    if v_asset.version_state = 'EVALUATION_PENDING'
      and p_run_id is null
      and exists (
        select 1
        from public.campaign_execution_asset_runs as active_run
        where active_run.execution_asset_id = v_asset.id
          and active_run.status = 'RUNNING'
      )
    then
      raise exception using errcode = '23514',
        message = 'The active Campaign execution Asset evaluation run is required.';
    end if;
    update public.campaign_execution_assets
    set version_state = 'EVALUATION_FAILED', updated_at = now()
    where id = v_asset.id
      and version_state = v_asset.version_state;
  elsif v_asset.version_state = 'CURRENT'
    and p_mark_stale
    and v_asset.lifecycle_state <> 'STALE'
  then
    update public.campaign_execution_assets
    set lifecycle_state = 'STALE',
        stale_at = now(),
        stale_reason = coalesce(nullif(btrim(p_block_code), ''), p_run_status),
        updated_at = now()
    where id = v_asset.id;
  end if;

  return v_asset.id;
end;
$$;

revoke all on function public.fail_campaign_execution_asset_evaluation_atomic(
  uuid, uuid, uuid, text, text, jsonb, text, text, boolean
) from public, anon, authenticated, authenticator, service_role;

grant execute on function public.fail_campaign_execution_asset_evaluation_atomic(
  uuid, uuid, uuid, text, text, jsonb, text, text, boolean
) to service_role;

create or replace function public.finalize_campaign_execution_asset_atomic(
  p_campaign_pilot_id uuid,
  p_execution_asset_id uuid,
  p_finalized_by uuid
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_asset public.campaign_execution_assets%rowtype;
  v_logical_asset_id uuid;
  v_version_state text;
  v_now timestamptz := now();
begin
  select asset.logical_asset_id, asset.version_state
  into v_logical_asset_id, v_version_state
  from public.campaign_execution_assets as asset
  where asset.id = p_execution_asset_id
    and asset.campaign_pilot_id = p_campaign_pilot_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'Creative Asset not found.';
  end if;
  if v_version_state <> 'CURRENT' then
    raise exception using errcode = '23514',
      message = 'Only the current Creative Asset version can be sent.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_logical_asset_id::text, 0));

  select asset.* into v_asset
  from public.campaign_execution_assets as asset
  where asset.id = p_execution_asset_id
    and asset.campaign_pilot_id = p_campaign_pilot_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'Creative Asset not found.';
  end if;
  if not exists (select 1 from public.users_profile where id = p_finalized_by) then
    raise exception using errcode = 'P0002', message = 'Actor was not found.';
  end if;
  if v_asset.version_state <> 'CURRENT' then
    raise exception using errcode = '23514',
      message = 'Only the current Creative Asset version can be sent.';
  end if;
  if v_asset.lifecycle_state = 'FINALIZED_FOR_PROPOSAL' then
    raise exception using errcode = '23505', message = 'This Creative Asset is already final.';
  end if;
  if v_asset.lifecycle_state = 'STALE' then
    raise exception using errcode = '23514',
      message = 'This Creative Asset version is stale. Use the current version instead.';
  end if;
  if exists (
    select 1
    from public.campaign_execution_assets as sibling
    where sibling.logical_asset_id = v_asset.logical_asset_id
      and sibling.id <> v_asset.id
      and sibling.lifecycle_state = 'FINALIZED_FOR_PROPOSAL'
  ) then
    raise exception using errcode = '23505',
      message = 'Another version of this Creative Asset is already final.';
  end if;

  update public.campaign_execution_assets
  set lifecycle_state = 'FINALIZED_FOR_PROPOSAL',
      finalized_by = p_finalized_by,
      finalized_at = v_now,
      updated_at = v_now
  where id = v_asset.id;

  return v_asset.id;
end;
$$;

revoke all on function public.finalize_campaign_execution_asset_atomic(uuid, uuid, uuid)
from public, anon, authenticated, authenticator, service_role;

grant execute on function public.finalize_campaign_execution_asset_atomic(uuid, uuid, uuid)
to service_role;

comment on column public.campaign_execution_assets.version_state is
  'Server-authoritative current/candidate state for an immutable logical Asset version.';
comment on column public.campaign_execution_asset_evaluations.execution_asset_content_hash is
  'The immutable content hash evaluated by this exact evaluation record.';
comment on function public.fail_campaign_execution_asset_evaluation_atomic(
  uuid, uuid, uuid, text, text, jsonb, text, text, boolean
) is
  'Settles a failed or blocked evaluation and preserves an edited candidate without replacing the current Asset.';

notify pgrst, 'reload schema';
