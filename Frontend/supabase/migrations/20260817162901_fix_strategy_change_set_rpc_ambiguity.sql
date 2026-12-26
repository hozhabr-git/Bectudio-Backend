-- Avoid collision between RETURNS TABLE output names and the change-items
-- unique-key columns in the original upsert function.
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
  ) on conflict on constraint campaign_creative_strategy_change_change_set_id_section_key_key
  do update set
    proposed_direction_id = excluded.proposed_direction_id,
    proposed_content_hash = excluded.proposed_content_hash,
    created_by = excluded.created_by,
    updated_at = now()
  returning id into v_item_id;
  return query select v_change_set_id, v_item_id;
end; $$;

revoke all on function public.upsert_campaign_creative_strategy_change_item_atomic(uuid,uuid,uuid,text,text,uuid,text,uuid) from public, anon, authenticated;
grant execute on function public.upsert_campaign_creative_strategy_change_item_atomic(uuid,uuid,uuid,text,text,uuid,text,uuid) to service_role;
