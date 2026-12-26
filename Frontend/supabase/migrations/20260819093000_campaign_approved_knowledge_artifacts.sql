create table if not exists public.campaign_approved_knowledge_artifacts (
  id uuid primary key default gen_random_uuid(),
  campaign_pilot_id uuid not null references public.campaign_pilots(id) on delete cascade,
  brain_build_id uuid not null references public.campaign_pilot_brain_builds(id) on delete cascade,
  stage_key text not null check (stage_key in ('CREATIVE_STRATEGY','VISUAL_DEVELOPMENT','CREATIVE_DEVELOPMENT')),
  artifact_key text not null check (char_length(btrim(artifact_key)) between 1 and 160),
  artifact_version text not null check (char_length(btrim(artifact_version)) between 1 and 80),
  content_hash text not null check (content_hash ~ '^[a-f0-9]{64}$'),
  openai_file_id text,
  vector_store_file_id text,
  ingestion_status text not null default 'UPLOADING' check (ingestion_status in ('UPLOADING','INDEXING','READY','FAILED','SUPERSEDED')),
  sanitized_error text,
  approved_by uuid not null references public.users_profile(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (campaign_pilot_id, brain_build_id, stage_key, artifact_key, content_hash)
);

create index if not exists campaign_approved_knowledge_retry_idx
  on public.campaign_approved_knowledge_artifacts(ingestion_status, updated_at)
  where ingestion_status in ('UPLOADING','INDEXING','FAILED');
create index if not exists campaign_approved_knowledge_current_idx
  on public.campaign_approved_knowledge_artifacts(campaign_pilot_id, brain_build_id, stage_key, artifact_key)
  where ingestion_status = 'READY';

alter table public.campaign_approved_knowledge_artifacts enable row level security;
alter table public.campaign_approved_knowledge_artifacts force row level security;
revoke all on public.campaign_approved_knowledge_artifacts from public, anon, authenticated;
grant all on public.campaign_approved_knowledge_artifacts to service_role;
