-- A person can intentionally carry any non-stale execution Asset into the
-- Proposal Builder. Evaluation remains visible guidance; it is not an approval
-- gate. Preserve the recorded actor, timestamp, version uniqueness and
-- service-only mutation boundary.

alter table public.campaign_execution_assets
  drop constraint campaign_execution_assets_finalized_shape;

alter table public.campaign_execution_assets
  add constraint campaign_execution_assets_finalized_shape check (
    lifecycle_state <> 'FINALIZED_FOR_PROPOSAL'
    or (
      finalized_by is not null
      and finalized_at is not null
      and stale_at is null
    )
  );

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
  v_now timestamptz := now();
begin
  perform pg_advisory_xact_lock(hashtextextended(p_execution_asset_id::text, 0));

  select asset.* into v_asset
  from public.campaign_execution_assets as asset
  where asset.id = p_execution_asset_id
    and asset.campaign_pilot_id = p_campaign_pilot_id
  for update;

  if not found then
    raise exception using errcode = 'P0002',
      message = 'Creative Asset not found.';
  end if;

  if not exists (select 1 from public.users_profile where id = p_finalized_by) then
    raise exception using errcode = 'P0002', message = 'Actor was not found.';
  end if;

  if v_asset.lifecycle_state = 'FINALIZED_FOR_PROPOSAL' then
    raise exception using errcode = '23505',
      message = 'This Creative Asset is already final.';
  end if;

  if v_asset.lifecycle_state = 'STALE' then
    raise exception using errcode = '23514',
      message = 'This Creative Asset version is stale. Use the current version instead.';
  end if;

  -- One final version per logical Asset keeps the Proposal source unambiguous.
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
from public, anon, authenticated, authenticator;

grant execute on function public.finalize_campaign_execution_asset_atomic(uuid, uuid, uuid)
to service_role;

comment on function public.finalize_campaign_execution_asset_atomic(uuid, uuid, uuid) is
  'Sends a non-stale execution Asset to Proposal Builder without treating evaluation status as an approval gate.';

notify pgrst, 'reload schema';
