alter table public.campaign_approved_knowledge_artifacts
  add column if not exists ready_at timestamptz;

update public.campaign_approved_knowledge_artifacts
set ready_at = updated_at
where ingestion_status = 'READY'
  and ready_at is null;

create index if not exists campaign_approved_knowledge_ready_lookup_idx
  on public.campaign_approved_knowledge_artifacts (
    campaign_pilot_id,
    brain_build_id,
    stage_key,
    artifact_key,
    ready_at desc
  )
  where ingestion_status = 'READY';
