create or replace function public.finalize_campaign_creative_foundation_atomic(
  p_campaign_pilot_id uuid,
  p_creative_brief_id uuid,
  p_ready_by uuid
)
returns table (
  foundation_snapshot_id uuid,
  snapshot_version integer,
  snapshot_hash text,
  reused_existing_snapshot boolean
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_section_keys constant text[] := array[
    'BIG_IDEA',
    'CAMPAIGN_THEME',
    'BRAND_NARRATIVE',
    'STORYTELLING',
    'MESSAGING_HIERARCHY',
    'CREATIVE_TERRITORIES'
  ];
  v_found_section_keys text[];
  v_direction record;
  v_brain_build_id uuid;
  v_brain_vector_store_id text;
  v_rule_version text;
  v_rule_content_hash text;
begin
  if p_campaign_pilot_id is null or p_creative_brief_id is null or p_ready_by is null then
    raise exception using errcode = '23514', message = 'Campaign, Creative Foundation, and approver are required.';
  end if;

  perform 1
  from public.campaign_creative_briefs as brief
  where brief.id = p_creative_brief_id
    and brief.campaign_pilot_id = p_campaign_pilot_id
  for update;
  if not found then
    raise exception using errcode = '23514', message = 'Creative Foundation does not belong to this Campaign.';
  end if;

  select pg_catalog.array_agg(
    direction.section_key
    order by pg_catalog.array_position(v_section_keys, direction.section_key)
  )
  into v_found_section_keys
  from public.campaign_creative_directions as direction
  where direction.creative_brief_id = p_creative_brief_id
    and direction.section_key = any(v_section_keys)
    and direction.is_selected = true
    and direction.development_state = 'REFINED';

  if v_found_section_keys is distinct from v_section_keys then
    raise exception using
      errcode = '23514',
      message = 'All six Creative Foundation sections need one selected Refined direction.';
  end if;

  select applicable.brain_build_id, applicable.vector_store_id
  into v_brain_build_id, v_brain_vector_store_id
  from public.get_current_applicable_campaign_brain_build(p_campaign_pilot_id) as applicable;
  if v_brain_build_id is null then
    raise exception using errcode = '23514', message = 'An applicable READY Campaign Brain is required.';
  end if;

  select rule.version, rule.content_hash
  into v_rule_version, v_rule_content_hash
  from public.campaign_creative_foundation_rule_versions as rule
  where rule.is_current = true;
  if v_rule_version is null then
    raise exception using errcode = '23514', message = 'A current Creative Foundation rule version is required.';
  end if;

  for v_direction in
    select direction.*
    from public.campaign_creative_directions as direction
    where direction.creative_brief_id = p_creative_brief_id
      and direction.section_key = any(v_section_keys)
      and direction.is_selected = true
      and direction.development_state = 'REFINED'
    order by pg_catalog.array_position(v_section_keys, direction.section_key)
    for update
  loop
    if v_direction.origin = 'COPILOT' and not exists (
      select 1
      from public.campaign_creative_messages as message
      join public.campaign_creative_agent_runs as run
        on run.id = message.agent_run_id
      where message.id = v_direction.source_message_id
        and message.role = 'ASSISTANT'
        and run.agent_kind = 'BRAINSTORMER'
        and run.brain_build_id = v_brain_build_id
        and run.campaign_vector_store_id = v_brain_vector_store_id
        and run.rule_version = v_rule_version
        and run.rule_content_hash = v_rule_content_hash
        and run.status = 'COMPLETED'
        and run.evidence_status = 'SUFFICIENT'
        and pg_catalog.jsonb_array_length(run.evidence_refs) > 0
        and message.sources = run.evidence_refs
    ) then
      raise exception using
        errcode = '23514',
        message = pg_catalog.format(
          'Section %s was created from an older Campaign Brain. Re-develop and refine it before final approval.',
          v_direction.section_key
        );
    end if;

    perform public.mark_campaign_creative_direction_ready_atomic(
      p_campaign_pilot_id,
      p_creative_brief_id,
      v_direction.section_key,
      v_direction.id,
      p_ready_by
    );
  end loop;

  return query
  select snapshot.foundation_snapshot_id,
         snapshot.snapshot_version,
         snapshot.snapshot_hash,
         snapshot.reused_existing_snapshot
  from public.create_campaign_creative_foundation_snapshot_atomic(
    p_campaign_pilot_id,
    p_creative_brief_id,
    p_ready_by
  ) as snapshot;
end;
$$;

revoke all on function public.finalize_campaign_creative_foundation_atomic(uuid, uuid, uuid)
  from public, anon, authenticated, authenticator;
grant execute on function public.finalize_campaign_creative_foundation_atomic(uuid, uuid, uuid)
  to service_role;

notify pgrst, 'reload schema';
