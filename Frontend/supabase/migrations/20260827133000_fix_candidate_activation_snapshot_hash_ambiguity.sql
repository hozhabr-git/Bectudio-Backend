-- Qualify the snapshot lookup inside the Candidate activation RPC.
-- The function returns a column named snapshot_hash, so an unqualified table
-- column with the same name is ambiguous in PL/pgSQL at runtime.

create or replace function public.activate_campaign_creative_foundation_publication_atomic(
  p_publication_id uuid,
  p_candidate_hash text,
  p_knowledge_ledger_id uuid,
  p_activated_by uuid
)
returns table (foundation_snapshot_id uuid, snapshot_version integer, snapshot_hash text)
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_publication public.campaign_creative_foundation_publications%rowtype;
  v_candidate public.campaign_creative_foundation_candidates%rowtype;
  v_ledger public.campaign_approved_knowledge_artifacts%rowtype;
  v_snapshot_id uuid;
  v_version integer;
begin
  perform 1 from public.users_profile where id = p_activated_by and global_role = 'PLATFORM_OWNER';
  if not found then raise exception using errcode = '42501', message = 'Only a Platform Owner can activate Campaign Strategy.'; end if;
  select * into v_publication from public.campaign_creative_foundation_publications
    where id = p_publication_id for update;
  if v_publication.id is null then raise exception using errcode = 'P0002', message = 'Strategy publication was not found.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_publication.candidate_id::text, 0));
  select * into v_candidate from public.campaign_creative_foundation_candidates
    where id = v_publication.candidate_id and status = 'PUBLICATION_PENDING' for update;
  if v_candidate.id is null or v_candidate.candidate_hash <> p_candidate_hash
     or v_publication.status not in ('PREPARING_KNOWLEDGE','READY_TO_ACTIVATE','FAILED_RETRYABLE') then
    raise exception using errcode = '23514', message = 'Strategy publication is stale or already completed.';
  end if;
  if v_candidate.base_foundation_snapshot_id is not null and not exists (
    select 1 from public.campaign_creative_foundation_snapshots as base
    where base.id = v_candidate.base_foundation_snapshot_id and base.is_current
      and base.status = 'READY' and base.snapshot_hash = v_candidate.base_foundation_snapshot_hash
  ) then raise exception using errcode = 'P0001', message = 'STRATEGY_UPDATE_CONFLICT'; end if;
  select * into v_ledger from public.campaign_approved_knowledge_artifacts
    where id = p_knowledge_ledger_id and campaign_pilot_id = v_candidate.campaign_pilot_id
      and brain_build_id = v_candidate.brain_build_id and stage_key = 'CREATIVE_STRATEGY'
      and artifact_key = 'creative-strategy' and content_hash = v_candidate.knowledge_content_hash
      and ingestion_status = 'READY' and ready_at is not null
      and nullif(btrim(openai_file_id), '') is not null
      and nullif(btrim(vector_store_file_id), '') is not null for update;
  if v_ledger.id is null then raise exception using errcode = '23514', message = 'Matching approved Strategy knowledge is not READY.'; end if;
  if exists (
    select 1 from public.campaign_creative_foundation_snapshots as existing_snapshot
    where existing_snapshot.creative_brief_id = v_candidate.creative_brief_id
      and existing_snapshot.snapshot_hash = v_candidate.candidate_hash
  ) then raise exception using errcode = '23505', message = 'This Strategy Candidate was already activated.'; end if;
  select coalesce(max(snapshot.version_number), 0) + 1 into v_version
  from public.campaign_creative_foundation_snapshots as snapshot
  where snapshot.creative_brief_id = v_candidate.creative_brief_id;
  update public.campaign_creative_foundation_snapshots as snapshot
  set is_current = false
  where snapshot.creative_brief_id = v_candidate.creative_brief_id and snapshot.is_current;
  insert into public.campaign_creative_foundation_snapshots (
    campaign_pilot_id, creative_brief_id, brain_build_id, brain_vector_store_id,
    brain_input_versions, rule_version, rule_content_hash, version_number,
    snapshot_hash, status, is_current, created_by, source_candidate_id,
    approved_knowledge_artifact_id
  ) values (
    v_candidate.campaign_pilot_id, v_candidate.creative_brief_id,
    v_candidate.brain_build_id, v_candidate.campaign_vector_store_id,
    v_candidate.brain_input_versions, v_candidate.rule_version,
    v_candidate.rule_content_hash, v_version, v_candidate.candidate_hash,
    'READY', true, p_activated_by, v_candidate.id, v_ledger.id
  ) returning id into v_snapshot_id;
  insert into public.campaign_creative_foundation_snapshot_items (
    foundation_snapshot_id, section_key, direction_id, readiness_id,
    title_snapshot, content_snapshot, content_hash, origin, source_message_id,
    agent_run_id, evidence_refs, ready_by, ready_at, rule_version,
    rule_content_hash, prompt_id, prompt_version, model, approved_at, approved_by
  ) select v_snapshot_id, item.section_key, item.direction_id, item.readiness_id,
    item.title_snapshot, item.content_snapshot, item.content_hash, item.origin,
    item.source_message_id, item.source_agent_run_id, item.evidence_refs,
    item.ready_by, item.ready_at, item.rule_version, item.rule_content_hash,
    item.prompt_id, item.prompt_version, item.model, item.approved_at, item.approved_by
  from public.campaign_creative_foundation_candidate_items as item
  where item.candidate_id = v_candidate.id;
  if (select count(*) from public.campaign_creative_foundation_snapshot_items as snapshot_item
      where snapshot_item.foundation_snapshot_id = v_snapshot_id) <> 6 then
    raise exception using errcode = '23514', message = 'Activated Strategy Snapshot is incomplete.';
  end if;
  update public.campaign_creative_foundation_candidates
    set status = 'PUBLISHED' where id = v_candidate.id;
  update public.campaign_creative_foundation_publications
    set status = 'ACTIVE', knowledge_ledger_id = v_ledger.id,
        activated_snapshot_id = v_snapshot_id, activated_at = now(), updated_at = now(),
        failure_code = null, failure_details = null,
        knowledge_cleanup_status = 'PENDING'
    where id = v_publication.id;
  if v_candidate.change_set_id is not null then
    update public.campaign_creative_strategy_change_sets
    set state = 'PUBLISHED', published_snapshot_id = v_snapshot_id,
        published_by = p_activated_by, published_at = now(), updated_at = now()
    where id = v_candidate.change_set_id and state = 'OPEN';
  end if;
  return query select v_snapshot_id, v_version, v_candidate.candidate_hash;
end;
$$;

