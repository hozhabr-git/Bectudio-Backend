-- Brand membership is a single flat role. Every member is an owner so
-- agent runs are not blocked by specialist or executive-manager checks.

with ranked as (
  select
    id,
    brand_id,
    user_id,
    row_number() over (
      partition by brand_id, user_id
      order by
        case role
          when 'OWNER' then 0
          when 'EXECUTIVE_MANAGER' then 1
          else 2
        end,
        created_at nulls last,
        id
    ) as rn
  from public.brand_memberships
),
kept as (
  select id, brand_id, user_id
  from ranked
  where rn = 1
),
dropped as (
  select ranked.id as dropped_id, kept.id as kept_id
  from ranked
  join kept
    on kept.brand_id = ranked.brand_id
   and kept.user_id = ranked.user_id
  where ranked.rn > 1
)
update public.brand_member_project_assignments assignment
set membership_id = dropped.kept_id
from dropped
where assignment.membership_id = dropped.dropped_id
  and not exists (
    select 1
    from public.brand_member_project_assignments existing
    where existing.membership_id = dropped.kept_id
  );

with ranked as (
  select
    id,
    row_number() over (
      partition by brand_id, user_id
      order by
        case role
          when 'OWNER' then 0
          when 'EXECUTIVE_MANAGER' then 1
          else 2
        end,
        created_at nulls last,
        id
    ) as rn
  from public.brand_memberships
)
delete from public.brand_memberships membership
using ranked
where membership.id = ranked.id
  and ranked.rn > 1;

update public.brand_memberships
set role = 'OWNER'
where role is distinct from 'OWNER';

create or replace function public.activate_redeemed_brand_membership_atomic(
  p_access_key_id uuid,
  p_user_id uuid
)
returns table (
  brand_id uuid,
  brand_name text,
  brand_status text,
  membership_id uuid,
  membership_user_id uuid,
  membership_role text,
  membership_status text,
  membership_invited_by uuid
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
declare
  v_access_key public.access_keys%rowtype;
  v_brand public.brands%rowtype;
  v_membership public.brand_memberships%rowtype;
  v_entitlement_id uuid;
  v_role text;
  v_invited_by uuid;
begin
  select *
    into v_access_key
    from public.access_keys
   where id = p_access_key_id
   for update;

  if not found
     or v_access_key.redeemed_by is distinct from p_user_id
     or v_access_key.redeemed_at is null
     or coalesce(v_access_key.redeemed_count, 0) < 1
     or v_access_key.status not in ('ACTIVE', 'REDEEMED') then
    raise exception 'The access key redemption could not be verified.';
  end if;

  if v_access_key.target_brand_id is null then
    raise exception 'The access key is missing a target brand.';
  end if;

  if v_access_key.type = 'CLAIM_BRAND'
     and v_access_key.target_role = 'OWNER' then
    v_role := 'OWNER';
    v_invited_by := null;
  elsif v_access_key.type = 'JOIN_BRAND'
        and v_access_key.target_role in ('OWNER', 'BRAND_SPECIALIST') then
    v_role := 'OWNER';
    v_invited_by := v_access_key.created_by;
  else
    raise exception 'The access key cannot activate a brand membership.';
  end if;

  select *
    into v_brand
    from public.brands
   where id = v_access_key.target_brand_id
   for update;

  if not found then
    raise exception 'The target brand could not be found.';
  end if;

  select id
    into v_entitlement_id
    from public.brand_entitlements
   where brand_id = v_brand.id
     and status = 'ACTIVE'
     and starts_at <= now()
     and (expires_at is null or expires_at > now())
   order by starts_at desc, id
   limit 1
   for update;

  if v_entitlement_id is null then
    raise exception 'The brand workspace is not currently available.';
  end if;

  insert into public.brand_memberships (
    brand_id,
    user_id,
    role,
    status,
    invited_by,
    expires_at
  )
  values (
    v_brand.id,
    p_user_id,
    v_role,
    'ACTIVE',
    v_invited_by,
    null
  )
  on conflict (brand_id, user_id, role) do update
     set status = 'ACTIVE',
         invited_by = case
           when v_access_key.type = 'JOIN_BRAND'
             then excluded.invited_by
           else public.brand_memberships.invited_by
         end,
         expires_at = null
  returning * into v_membership;

  return query
    select
      v_brand.id,
      v_brand.name,
      v_brand.status,
      v_membership.id,
      v_membership.user_id,
      v_membership.role,
      v_membership.status,
      v_membership.invited_by;
end;
$$;

revoke all on function public.activate_redeemed_brand_membership_atomic(
  uuid,
  uuid
) from public, anon, authenticated;
grant execute on function public.activate_redeemed_brand_membership_atomic(
  uuid,
  uuid
) to service_role;

create or replace function public.activate_demo_access_atomic(
  p_brand_id uuid,
  p_plan_id uuid,
  p_user_id uuid,
  p_role text,
  p_invited_by uuid,
  p_expires_at timestamptz,
  p_idempotency_key text
)
returns table (
  membership_id uuid,
  membership_brand_id uuid,
  membership_user_id uuid,
  membership_role text,
  membership_status text,
  entitlement_id uuid,
  entitlement_brand_id uuid,
  entitlement_plan_id uuid,
  entitlement_source text,
  entitlement_status text,
  entitlement_starts_at timestamptz,
  entitlement_expires_at timestamptz,
  entitlement_granted_by uuid,
  entitlement_manual_reference text,
  entitlement_internal_note text,
  entitlement_created_at timestamptz,
  included_agent_keys text[],
  matched_agent_keys text[],
  agent_entitlement_count integer
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_membership public.brand_memberships%rowtype;
  v_grant record;
  v_starts_at timestamptz := now();
begin
  if p_role not in ('OWNER', 'EXECUTIVE_MANAGER', 'BRAND_SPECIALIST') then
    raise exception 'Unsupported demo membership role.';
  end if;
  p_role := 'OWNER';
  if p_expires_at is not null and p_expires_at <= v_starts_at then
    raise exception 'Demo access has already expired.';
  end if;

  perform 1
    from public.brands
   where id = p_brand_id
   for update;
  if not found then
    raise exception 'Brand could not be found.';
  end if;

  insert into public.brand_memberships (
    brand_id,
    user_id,
    role,
    status,
    invited_by,
    expires_at
  )
  values (
    p_brand_id,
    p_user_id,
    p_role,
    'ACTIVE',
    p_invited_by,
    p_expires_at
  )
  on conflict (brand_id, user_id, role) do update
     set status = 'ACTIVE',
         invited_by = excluded.invited_by,
         expires_at = excluded.expires_at
  returning * into v_membership;

  select *
    into v_grant
    from public.grant_brand_access_atomic(
      p_brand_id,
      p_plan_id,
      'DEMO',
      v_starts_at,
      p_expires_at,
      p_user_id,
      'access_key:' || nullif(btrim(p_idempotency_key), ''),
      'Granted via DEMO_ACCESS key redemption',
      'demo_access_key:' || nullif(btrim(p_idempotency_key), '')
    );

  if v_grant.entitlement_id is null then
    raise exception 'Demo access grant could not be created.';
  end if;

  return query
    select
      v_membership.id,
      v_membership.brand_id,
      v_membership.user_id,
      v_membership.role,
      v_membership.status,
      v_grant.entitlement_id,
      v_grant.entitlement_brand_id,
      v_grant.entitlement_plan_id,
      v_grant.entitlement_source,
      v_grant.entitlement_status,
      v_grant.entitlement_starts_at,
      v_grant.entitlement_expires_at,
      v_grant.entitlement_granted_by,
      v_grant.entitlement_manual_reference,
      v_grant.entitlement_internal_note,
      v_grant.entitlement_created_at,
      v_grant.included_agent_keys,
      v_grant.matched_agent_keys,
      v_grant.agent_entitlement_count;
end;
$$;

revoke all on function public.activate_demo_access_atomic(
  uuid, uuid, uuid, text, uuid, timestamptz, text
) from public, anon, authenticated;
grant execute on function public.activate_demo_access_atomic(
  uuid, uuid, uuid, text, uuid, timestamptz, text
) to service_role;

notify pgrst, 'reload schema';
