-- Persist structured Creative Evaluator findings without changing Campaign
-- document upload, versioning, or Campaign Brain build behavior.

alter table public.campaign_creative_evaluations
  add column if not exists violated_criteria jsonb not null default '[]'::jsonb,
  add column if not exists evidence_source text;

alter table public.campaign_creative_evaluations
  drop constraint if exists campaign_creative_evaluations_violated_criteria_array;

alter table public.campaign_creative_evaluations
  add constraint campaign_creative_evaluations_violated_criteria_array
  check (jsonb_typeof(violated_criteria) = 'array');

notify pgrst, 'reload schema';
