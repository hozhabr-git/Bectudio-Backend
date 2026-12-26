-- Creative Evaluator findings carry how sure the evaluator was.
--
-- This column reached the database on its own, ahead of the six-section
-- taxonomy rewrite it was originally written alongside. That rewrite was never
-- applied and has since been dropped, but the column stayed: the Creative
-- Ideation reader names it in its select list, so a database without it fails
-- the query outright with Postgres 42703. It is recorded here under the name
-- and timestamp the database already has for it, so a fresh project and the
-- live one agree.

alter table public.campaign_creative_evaluations
  add column if not exists confidence numeric;

alter table public.campaign_creative_evaluations
  drop constraint if exists campaign_creative_evaluations_confidence_check;

alter table public.campaign_creative_evaluations
  add constraint campaign_creative_evaluations_confidence_check check (
    confidence is null or (confidence >= 0 and confidence <= 1)
  );

comment on column public.campaign_creative_evaluations.confidence is
  'Evaluator confidence in its own finding, between 0 and 1. Null when the evaluator did not report one.';

notify pgrst, 'reload schema';
