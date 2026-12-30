# Supabase Database Setup

This repository runs Supabase locally. Do not link the CLI to a hosted project
and do not push migrations to Supabase Cloud.

`npm run supabase:start` serves the API at `http://127.0.0.1:54321`. Copy the
anon and service-role keys from `npm run supabase:status` into `.env`:

```
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_JWKS_URL=http://127.0.0.1:54321/auth/v1/.well-known/jwks.json
```

`sh docker/up.sh` serves that same local Supabase at `https://app.bextudio.com`.
Do not run `npm run supabase:start` while the Compose stack is up. Both use the
same container names.

Run migrations in timestamp order against the local database. For manual setup,
use Studio at `http://127.0.0.1:54323`.

## Fresh Project

1. Open Studio (`http://127.0.0.1:54323`) -> SQL Editor.
2. Paste and run `supabase/migrations/setup-all.sql`.
   - This generated script is intended only for an empty project.
  - It includes every timestamped migration through
    `20261010124500_brand_pattern_assets.sql`.
   - Regenerate it after adding a migration with
     `npm run db:generate-bundles`.
   - The script does **not** run
     `alter table storage.objects enable/force row level security;` —
     those statements require the `supabase_storage_admin` role, and
     RLS on `storage.objects` is already enabled on the local stack.
3. Paste and run seed files in this order:
   - `supabase/seeds/plans.sql`
   - `supabase/seeds/agents.sql`
   - `supabase/seeds/questions_sections.sql`
   - `supabase/seeds/questions.sql`
4. Reload the PostgREST schema cache:

```sql
NOTIFY pgrst, 'reload schema';
```

5. Verify the latest tables exist, including `rate_limits`, `demo_requests`,
   `brand_api_keys`, `agent_run_usage`,
   `ai_usage_reservations`, `stakeholder_interview_reports`,
   `brand_agent_settings`, `futures_research_reports`,
   `storage_cleanup_jobs`, Campaign Studio tables, and OpenAI File Search
   mapping columns on `knowledge_bases` / `knowledge_files`.

## Existing Project

If the base schema already exists, do not skip ahead. Run only the missing
migrations in timestamp order:

<!-- BEGIN GENERATED MIGRATION LIST -->
- `20260719071050_initial_schema.sql`
- `20260719071100_add_access_key_resend_email_id.sql`
- `20260719071112_add_change_request_reason.sql`
- `20260719071119_create_private_file_bucket.sql`
- `20260719071126_unique_knowledge_files_brand_file.sql`
- `20260719071135_tighten_users_profile_role.sql`
- `20260719071142_intake_builder_status.sql`
- `20260719071149_enable_rls_deny_by_default.sql`
- `20260719071155_performance_indexes.sql`
- `20260719071201_rate_limits.sql`
- `20260719071210_demo_requests.sql`
- `20260719071213_pgvector_knowledge_chunks.sql`
- `20260719071219_brand_api_keys.sql`
- `20260719071227_brand_icons.sql`
- `20260719071240_openrouter_ops.sql`
- `20260719071247_ensure_brand_ops_columns.sql`
- `20260719071253_fast_intake_autosave.sql`
- `20260719071255_batch_intake_autosave.sql`
- `20260719071257_stakeholder_interviews.sql`
- `20260719071301_stakeholder_annotation_replies.sql`
- `20260719071303_plan_credits.sql`
- `20260719071306_brand_agent_settings.sql`
- `20260719071308_futures_research.sql`
- `20260719071311_futures_research_storyline.sql`
- `20260719071313_atomic_workflows.sql`
- `20260719071318_ai_budget_reservations.sql`
- `20260719071328_atomic_file_workflows.sql`
- `20260719071337_atomic_module_review.sql`
- `20260719071341_atomic_rag_promotion.sql`
- `20260719071343_storage_cleanup_outbox.sql`
- `20260719071345_atomic_brand_access_grants.sql`
- `20260719071347_atomic_rag_approval.sql`
- `20260719071352_release_race_hardening.sql`
- `20260719071356_atomic_brand_creation.sql`
- `20260719071359_atomic_intake_reordering.sql`
- `20260719071410_atomic_redeemed_brand_membership.sql`
- `20260719071425_rag_approval_consistency.sql`
- `20260719071434_city_model_district_files.sql`
- `20260719071446_unified_commenting.sql`
- `20260719071448_drop_pdf_annotations.sql`
- `20260719071450_deliverable_markdown.sql`
- `20260719071453_review_comment_audience.sql`
- `20260719071455_commenting_constraints.sql`
- `20260719071501_comment_highlights.sql`
- `20260719071505_audit_logs_created_at_index.sql`
- `20260719071511_rag_search_recall.sql`
- `20260719071523_aesthetics_deliverables.sql`
- `20260719071536_intake_answer_marked_done.sql`
- `20260719071539_brand_slogan_textarea.sql`
- `20260719071541_files_approved_at.sql`
- `20260719071543_demote_document_from_rag.sql`
- `20260719071545_brain_build_schedule.sql`
- `20260719071548_seed_agents_catalog.sql`
- `20260719071549_agent_runs_session_id.sql`
- `20260719071551_openai_file_search_mapping.sql`
- `20260719071554_global_provider_api_keys.sql`
- `20260719083935_grant_service_role_data_api_access.sql`
- `20260720101625_brand_ai_usage_summary.sql`
- `20260729075719_harden_add_review_comment_execute_acl.sql`
- `20260729081924_create_campaign_pilot_core_schema.sql`
- `20260801163038_campaign_pilot_document_versioning.sql`
- `20260802183000_campaign_creative_ideation.sql`
- `20260802190000_request_campaign_pilot_brain_build_atomic.sql`
- `20260802200000_separate_campaign_phase2_approval.sql`
- `20260802203000_fix_campaign_document_approval_ambiguity.sql`
- `20260802204000_fix_campaign_pilot_brain_build_request_ambiguity.sql`
- `20260803103000_auto_queue_campaign_brain_after_phase2_approval.sql`
- `20260803121500_supersede_outdated_campaign_brain_builds.sql`
- `20260803133000_add_creative_evaluation_evidence.sql`
- `20260803143000_align_campaign_creative_evaluator_schema.sql`
- `20260803150000_enforce_campaign_brain_source_isolation.sql`
- `20260803153000_rebuild_stale_campaign_brain.sql`
- `20260808163916_campaign_creative_directions.sql`
- `20260809162052_campaign_creative_foundation_prerequisites.sql`
- `20260810091721_grant_creative_message_archive_access.sql`
- `20260810092519_campaign_art_direction_agents.sql`
- `20260810130101_add_creative_evaluation_confidence.sql`
- `20260810131500_campaign_key_visual_concepts.sql`
- `20260810134500_campaign_key_visual_moodboards.sql`
- `20260810141028_finalize_creative_foundation_atomic.sql`
- `20260810150000_remove_creative_platform_from_foundation.sql`
- `20260810152550_campaign_moodboard_composite_image.sql`
- `20260811103000_require_visual_evaluator_alignment_for_proposal.sql`
- `20260811131500_allow_human_confirmation_after_completed_moodboard_evaluation.sql`
- `20260811145912_campaign_execution_asset_evaluator_6.sql`
- `20260811210000_require_approved_evaluator_6_rules.sql`
- `20260813005141_activate_approved_evaluator_6_rules.sql`
- `20260813013539_secure_execution_asset_creation_rpc.sql`
- `20260813120000_campaign_creative_development_assets.sql`
- `20260813150000_campaign_creative_asset_aspect_ratio.sql`
- `20260814181044_allow_all_execution_asset_statuses_in_proposal.sql`
- `20260814181126_execution_asset_revision_promotion.sql`
- `20260815054734_fix_creative_copilot_runtime_guards.sql`
- `20260815194500_approved_creative_foundation_directions.sql`
- `20260817135019_versioned_strategy_updates.sql`
- `20260817150000_campaign_presentation_builder.sql`
- `20260817151000_campaign_execution_departments.sql`
- `20260817162901_fix_strategy_change_set_rpc_ambiguity.sql`
- `20260817170000_media_plan_execution_tracks.sql`
- `20260817180000_campaign_proposal_workflow.sql`
- `20260817181000_campaign_proposal_publication.sql`
- `20260817182000_default_kanoon_proposal_logo.sql`
- `20260818113000_allow_human_confirmed_key_visuals_for_moodboard.sql`
- `20260818140000_fix_media_plan_execution_track_approval_ambiguity.sql`
- `20260818141230_resolve_campaign_approver_auth_identity.sql`
- `20260818141539_qualify_media_plan_track_conflict_target.sql`
- `20260818153432_durable_campaign_brain_build_queue.sql`
- `20260818184500_add_realtime_campaign_brain_build_status.sql`
- `20260818193000_fix_campaign_brain_worker_claim_privileges.sql`
- `20260819090000_campaign_studio_agent_prompt_versions.sql`
- `20260819093000_campaign_approved_knowledge_artifacts.sql`
- `20260819150000_add_ready_at_to_approved_knowledge_artifacts.sql`
- `20260820233011_delete_campaign_pilot_atomic.sql`
- `20260823131954_drop_creative_foundation_current_ready_check.sql`
- `20260823132651_allow_snapshot_current_demotion.sql`
- `20260824102846_brand_image_assets.sql`
- `20260824135036_brand_character_and_logo_sources.sql`
- `20260826180000_campaign_creative_foundation_candidates.sql`
- `20260827114500_campaign_knowledge_cleanup_reconciliation.sql`
- `20260827133000_fix_candidate_activation_snapshot_hash_ambiguity.sql`
- `20260827141426_agent_output_locale_contract.sql`
- `20260827143000_require_aligned_key_visual_selection.sql`
- `20260827153000_require_aligned_moodboard_approval.sql`
- `20260915100500_user_agent_overrides.sql`
- `20261003103000_seed_campaign_studio_agent.sql`
- `20261003170000_brand_member_project_assignments.sql`
- `20261010124500_brand_pattern_assets.sql`
- `20261013190000_skill_and_knowledge_versions.sql`
- `20261021110000_fix_direction_dependency_trigger.sql`
- `20261024120000_vip_skill_assignments.sql`
- `20261024140000_vip_skill_runtime_agent.sql`
- `20261026150000_vip_skill_plugin_group.sql`
- `20261028160000_delete_brand_with_brain.sql`
- `20261102123000_agent_generated_media_pins.sql`
- `20261102180000_vip_skill_studio.sql`
- `20261109133000_agent_generated_media_prompt.sql`
- `20261111163000_vip_skill_zip_group.sql`
- `20261117100000_flat_brand_owner_role.sql`
- `20261209140000_agent_skill_chat_indexes.sql`
- `20261213120000_plugin_maker_projects.sql`
- `20261213140000_plugin_maker_files_limit.sql`
- `20261214110000_agent_history_per_user.sql`
- `20261219180000_plugin_maker_chats.sql`
- `20261230170000_provider_settings.sql`
- `20261230180000_brand_provider_preferences.sql`
<!-- END GENERATED MIGRATION LIST -->

## Required local Auth configuration

These values live in `supabase/config.toml` for the CLI stack and in
`docker/.env` for the Compose stack. Studio is at `http://127.0.0.1:54323`.

1. Authentication -> Providers -> Google: enable and paste Google OAuth Client
   ID and Secret if Google sign-in is used.
2. Authentication -> URL Configuration:
   - Site URL: `http://127.0.0.1:3000` for the CLI stack, or
     `https://app.bextudio.com` for the Compose stack.
   - Additional Redirect URLs: include `https://app.bextudio.com/callback`,
     `http://localhost:3000/callback`, and
     `http://127.0.0.1:3000/callback`.
3. Authentication -> Sign-In Providers -> Email: keep enabled.
4. Authentication -> Sign-In Providers -> Allow linking of identities with the
   same email: ON.
5. Storage: confirm bucket `bextudio-files` is private.

## Security Expectations

- RLS is enabled and forced with deny-by-default policies for public app
  tables.
- Browser clients must not query business tables directly with anon/auth keys.
- The app uses the Supabase service role only from server-side code.
- `rate_limits` is private and written through the service-role RPC
  `increment_rate_limit`.

## Creating The First Platform Owner

Load local env values first, then run:

```powershell
npx tsx scripts/invite-admin.ts owner@example.com
```

After the user accepts the invite and signs in once, run the same command again
to promote the profile to `PLATFORM_OWNER`.

## Brand API Key Execution

Apply `20261230170000_provider_settings.sql` and
`20261230180000_brand_provider_preferences.sql` to enable provider settings.
In Admin → Brand Brain Information → brand → Brand API keys, the guest flag
controls execution: guests use platform credentials; other brands use only
their own enabled provider credentials from `brand_provider_credentials`.
Missing preferences default to non-guest. Missing, disabled, or unreadable
brand credentials stop execution without falling back to platform keys.
Existing brand-specific records in the older `brand_api_keys` table are not
automatically migrated; save those keys through the new brand settings.

The Nest backend must point `PROVIDER_SETTINGS_SUPABASE_URL` and
`PROVIDER_SETTINGS_SERVICE_ROLE_KEY` at the same credential store as Next.js,
and use the same encryption key configuration. These are server-only secrets.
Credential selection is checked for each request. Shared Higgsfield OAuth/CLI
accounts are restricted to guests; other brands use the API-key integration.
Adding a provider to Settings does not create a new model integration.

## Common Setup Errors

- Missing `users_profile`: migrations were not applied.
- Missing `rate_limits`: `20260719071201_rate_limits.sql` was not applied.
- `PGRST002`: run `NOTIFY pgrst, 'reload schema';` or restart the Supabase
  project.
- Service role failures: re-copy `SUPABASE_SERVICE_ROLE_KEY` into the server
  environment.
- A notice about skipping the brand icon storage policy means the SQL Editor
  role does not own `storage.objects`. Create the public-read policy through
  the Storage UI; application tables remain deny-by-default.
