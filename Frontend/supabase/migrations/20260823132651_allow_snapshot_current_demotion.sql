create or replace function public.enforce_campaign_creative_snapshot_stale_transition()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if old.is_current
     and not new.is_current
     and (to_jsonb(new) - 'is_current')
         is not distinct from
         (to_jsonb(old) - 'is_current') then
    return new;
  end if;

  if old.status <> 'READY'
     or new.status <> 'STALE'
     or (to_jsonb(new) - 'status' - 'stale_at' - 'stale_reason')
        is distinct from
        (to_jsonb(old) - 'status' - 'stale_at' - 'stale_reason') then
    raise exception using
      errcode = '23514',
      message = 'Creative Foundation Snapshot history is immutable.';
  end if;
  return new;
end;
$$;
