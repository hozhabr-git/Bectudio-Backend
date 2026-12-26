-- The durable queue added lease/retry columns after the original worker grants.
-- Keep table writes private and let only service_role execute the atomic claim.

alter function public.claim_next_campaign_pilot_brain_build(uuid)
  security definer;

-- Output-column names are PL/pgSQL variables. Qualify the CTE projection so
-- PostgREST calls do not fail with `campaign_pilot_id is ambiguous`.
create or replace function public.claim_next_campaign_pilot_brain_build(
  p_campaign_pilot_id uuid default null
)
returns table (
  brain_build_id uuid,
  campaign_pilot_id uuid,
  build_number integer,
  attempt_count integer
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  update public.campaign_pilot_brain_builds as expired
  set status = 'PENDING',
      next_attempt_at = now(),
      lease_expires_at = null,
      sanitized_error = 'The previous Campaign Brain worker lease expired. Retrying automatically.',
      updated_at = now()
  where expired.status = 'BUILDING'
    and expired.lease_expires_at is not null
    and expired.lease_expires_at <= now()
    and (p_campaign_pilot_id is null or expired.campaign_pilot_id = p_campaign_pilot_id);

  return query
  with candidate as (
    select queued.id
    from public.campaign_pilot_brain_builds as queued
    where queued.status = 'PENDING'
      and queued.next_attempt_at <= now()
      and (p_campaign_pilot_id is null or queued.campaign_pilot_id = p_campaign_pilot_id)
      and not exists (
        select 1
        from public.campaign_pilot_brain_builds as active
        where active.campaign_pilot_id = queued.campaign_pilot_id
          and active.status = 'BUILDING'
      )
    order by queued.next_attempt_at asc, queued.created_at asc
    for update skip locked
    limit 1
  ), claimed as (
    update public.campaign_pilot_brain_builds as claimed_build
    set status = 'BUILDING',
        attempt_count = claimed_build.attempt_count + 1,
        started_at = coalesce(claimed_build.started_at, now()),
        last_attempt_at = now(),
        lease_expires_at = now() + interval '30 minutes',
        sanitized_error = null,
        updated_at = now()
    from candidate
    where claimed_build.id = candidate.id
      and claimed_build.status = 'PENDING'
    returning claimed_build.id,
      claimed_build.campaign_pilot_id,
      claimed_build.build_number,
      claimed_build.attempt_count
  )
  select claimed.id,
    claimed.campaign_pilot_id,
    claimed.build_number,
    claimed.attempt_count
  from claimed;
end;
$$;

revoke all on function public.claim_next_campaign_pilot_brain_build(uuid)
  from public, anon, authenticated;

grant execute on function public.claim_next_campaign_pilot_brain_build(uuid)
  to service_role;

grant update (
  attempt_count,
  next_attempt_at,
  last_attempt_at,
  lease_expires_at,
  vector_store_id
) on table public.campaign_pilot_brain_builds to service_role;

comment on function public.claim_next_campaign_pilot_brain_build(uuid) is
  'Atomically claims one pending Campaign Brain build. SECURITY DEFINER is restricted to service_role so lease and retry columns remain inaccessible to browser roles.';
