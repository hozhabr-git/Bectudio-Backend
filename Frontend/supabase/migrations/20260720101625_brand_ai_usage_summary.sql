create or replace function public.get_brand_ai_usage_summary(
  p_brand_id uuid
)
returns table (
  monthly_budget_cents integer,
  spent_cents numeric,
  reserved_cents numeric,
  remaining_cents numeric,
  text_cost_cents numeric,
  image_cost_cents numeric,
  embedding_cost_cents numeric,
  text_requests bigint,
  image_requests bigint,
  embedding_requests bigint
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with month_usage as (
    select
      coalesce(sum(cost_cents), 0) as spent_cents,
      coalesce(sum(cost_cents) filter (where kind = 'TEXT'), 0) as text_cost_cents,
      coalesce(sum(cost_cents) filter (where kind = 'IMAGE'), 0) as image_cost_cents,
      coalesce(sum(cost_cents) filter (where kind = 'EMBEDDING'), 0) as embedding_cost_cents,
      count(*) filter (where kind = 'TEXT') as text_requests,
      count(*) filter (where kind = 'IMAGE') as image_requests,
      count(*) filter (where kind = 'EMBEDDING') as embedding_requests
    from public.agent_run_usage
    where brand_id = p_brand_id
      and created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc'
  ),
  active_reservations as (
    select coalesce(sum(reserved_cents), 0) as reserved_cents
    from public.ai_usage_reservations
    where brand_id = p_brand_id
      and status = 'RESERVED'
      and expires_at > now()
  )
  select
    b.monthly_budget_cents,
    u.spent_cents,
    r.reserved_cents,
    case
      when b.monthly_budget_cents is null then null
      else greatest(b.monthly_budget_cents - u.spent_cents - r.reserved_cents, 0)
    end as remaining_cents,
    u.text_cost_cents,
    u.image_cost_cents,
    u.embedding_cost_cents,
    u.text_requests,
    u.image_requests,
    u.embedding_requests
  from public.brands b
  cross join month_usage u
  cross join active_reservations r
  where b.id = p_brand_id;
$$;

revoke all on function public.get_brand_ai_usage_summary(uuid)
from public, anon, authenticated;

grant execute on function public.get_brand_ai_usage_summary(uuid)
to service_role;

notify pgrst, 'reload schema';
