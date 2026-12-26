-- Repair deployments where the Creative Evaluator runtime contract reached the
-- application before its additive persistence columns were present.
-- Existing evaluation rows remain valid: violated_criteria receives an empty
-- JSON array and evidence_source remains nullable.

alter table public.campaign_creative_evaluations
  add column if not exists violated_criteria jsonb not null default '[]'::jsonb,
  add column if not exists evidence_source text;

notify pgrst, 'reload schema';
