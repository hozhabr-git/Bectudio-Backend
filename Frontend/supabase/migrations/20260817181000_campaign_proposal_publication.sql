alter table public.campaign_proposal_workflows
  add column if not exists public_token_hash text unique,
  add column if not exists published_at timestamptz,
  add column if not exists revoked_at timestamptz;

create index if not exists campaign_proposal_workflows_public_token_idx
  on public.campaign_proposal_workflows(public_token_hash)
  where published_at is not null and revoked_at is null;
