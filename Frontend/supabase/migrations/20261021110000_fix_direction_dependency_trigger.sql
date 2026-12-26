-- Approval updates approved_at. The dependency trigger still read
-- development_state and is_selected after those columns were dropped, so
-- every approval failed with "record old has no field development_state".
create or replace function public.invalidate_campaign_creative_foundation_direction_dependency()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if old.title is distinct from new.title
     or old.content is distinct from new.content
     or old.section_key is distinct from new.section_key
     or old.origin is distinct from new.origin
     or old.source_message_id is distinct from new.source_message_id
     or old.approved_at is distinct from new.approved_at
     or old.approved_by is distinct from new.approved_by then
    update public.campaign_creative_direction_readiness
    set readiness_state = 'STALE',
        stale_at = now(),
        stale_reason = 'A selected Creative Direction dependency changed.'
    where direction_id = old.id
      and readiness_state = 'READY_FOR_VISUAL_DEVELOPMENT';
  end if;
  return new;
end;
$$;
