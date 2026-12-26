-- Additive, nullable locale provenance for every Campaign Studio stage.
-- Existing mixed-language artifacts are never guessed from JSON or visual data.

alter table public.campaign_creative_agent_runs
  add column output_locale text,
  add column text_direction text,
  add column locale_source text,
  add constraint campaign_creative_agent_runs_text_direction_check
    check (text_direction is null or text_direction in ('ltr', 'rtl'));

alter table public.campaign_art_directions
  add column output_locale text,
  add column text_direction text,
  add column locale_source text,
  add constraint campaign_art_directions_text_direction_check
    check (text_direction is null or text_direction in ('ltr', 'rtl'));

alter table public.campaign_art_direction_runs
  add column output_locale text,
  add column text_direction text,
  add column locale_source text,
  add column resolved_prompt_version text,
  add column resolved_prompt_content_hash text,
  add constraint campaign_art_direction_runs_text_direction_check
    check (text_direction is null or text_direction in ('ltr', 'rtl'));

alter table public.campaign_key_visual_concepts
  add column output_locale text,
  add column text_direction text,
  add column locale_source text,
  add constraint campaign_key_visual_concepts_text_direction_check
    check (text_direction is null or text_direction in ('ltr', 'rtl'));

alter table public.campaign_key_visual_runs
  add column output_locale text,
  add column text_direction text,
  add column locale_source text,
  add column resolved_prompt_version text,
  add column resolved_prompt_content_hash text,
  add constraint campaign_key_visual_runs_text_direction_check
    check (text_direction is null or text_direction in ('ltr', 'rtl'));

alter table public.campaign_key_visual_moodboards
  add column output_locale text,
  add column text_direction text,
  add column locale_source text,
  add constraint campaign_key_visual_moodboards_text_direction_check
    check (text_direction is null or text_direction in ('ltr', 'rtl'));

alter table public.campaign_key_visual_moodboard_runs
  add column output_locale text,
  add column text_direction text,
  add column locale_source text,
  add column resolved_prompt_version text,
  add column resolved_prompt_content_hash text,
  add constraint campaign_key_visual_moodboard_runs_text_direction_check
    check (text_direction is null or text_direction in ('ltr', 'rtl'));

alter table public.campaign_execution_assets
  add column output_locale text,
  add column text_direction text,
  add column locale_source text,
  add constraint campaign_execution_assets_text_direction_check
    check (text_direction is null or text_direction in ('ltr', 'rtl'));

alter table public.campaign_execution_asset_runs
  add column output_locale text,
  add column text_direction text,
  add column locale_source text,
  add column resolved_prompt_version text,
  add column resolved_prompt_content_hash text,
  add constraint campaign_execution_asset_runs_text_direction_check
    check (text_direction is null or text_direction in ('ltr', 'rtl'));

alter table public.campaign_proposal_workflows
  add column output_locale text,
  add column text_direction text,
  add column locale_source text,
  add constraint campaign_proposal_workflows_text_direction_check
    check (text_direction is null or text_direction in ('ltr', 'rtl'));

alter table public.campaign_proposal_track_entries
  add column output_locale text,
  add column text_direction text,
  add column locale_source text,
  add column generation_prompt_version text,
  add column generation_prompt_content_hash text,
  add column evaluation_prompt_version text,
  add column evaluation_prompt_content_hash text,
  add constraint campaign_proposal_track_entries_text_direction_check
    check (text_direction is null or text_direction in ('ltr', 'rtl'));

alter table public.campaign_proposal_slides
  add column output_locale text,
  add column text_direction text,
  add column locale_source text,
  add column resolved_prompt_version text,
  add column resolved_prompt_content_hash text,
  add constraint campaign_proposal_slides_text_direction_check
    check (text_direction is null or text_direction in ('ltr', 'rtl'));

alter table public.campaign_proposal_slide_visuals
  add column resolved_prompt_version text,
  add column resolved_prompt_content_hash text;

-- Historical language_code used a default before request-language capture existed.
-- Preserve ambiguity instead of falsely stamping old Persian artifacts as English.
update public.campaign_creative_agent_runs
set locale_source = 'REVIEW_REQUIRED'
where output_locale is null and locale_source is null;

update public.campaign_art_directions set locale_source = 'REVIEW_REQUIRED'
where output_locale is null and locale_source is null;
update public.campaign_art_direction_runs set locale_source = 'REVIEW_REQUIRED'
where output_locale is null and locale_source is null;
update public.campaign_key_visual_concepts set locale_source = 'REVIEW_REQUIRED'
where output_locale is null and locale_source is null;
update public.campaign_key_visual_runs set locale_source = 'REVIEW_REQUIRED'
where output_locale is null and locale_source is null;
update public.campaign_key_visual_moodboards set locale_source = 'REVIEW_REQUIRED'
where output_locale is null and locale_source is null;
update public.campaign_key_visual_moodboard_runs set locale_source = 'REVIEW_REQUIRED'
where output_locale is null and locale_source is null;
update public.campaign_execution_assets set locale_source = 'REVIEW_REQUIRED'
where output_locale is null and locale_source is null;
update public.campaign_execution_asset_runs set locale_source = 'REVIEW_REQUIRED'
where output_locale is null and locale_source is null;

update public.campaign_proposal_workflows
set locale_source = 'REVIEW_REQUIRED'
where output_locale is null and locale_source is null;

update public.campaign_proposal_track_entries
set locale_source = 'REVIEW_REQUIRED'
where output_locale is null and locale_source is null;

update public.campaign_proposal_slides
set locale_source = 'REVIEW_REQUIRED'
where output_locale is null and locale_source is null;

comment on column public.campaign_proposal_workflows.output_locale is
  'Resolved locale for user-facing Agent output; precedence is explicit request, current request, conversation, campaign, brand, platform default.';
