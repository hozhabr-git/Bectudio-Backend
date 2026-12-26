import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  creativeFoundationSectionDefinitions,
  isCreativeFoundationSectionKey,
} from "@/features/campaign-studio/creative-ideation/types";

const root = process.cwd();
const migration = readFileSync(
  join(
    root,
    "supabase",
    "migrations",
    "20260809162052_campaign_creative_foundation_prerequisites.sql",
  ),
  "utf8",
);
const services = readFileSync(
  join(root, "features", "campaign-studio", "creative-ideation", "services.ts"),
  "utf8",
);
const agentActions = readFileSync(
  join(root, "features", "campaign-studio", "creative-ideation", "actions.ts"),
  "utf8",
);
const agents = readFileSync(
  join(root, "features", "campaign-studio", "creative-ideation", "agents.ts"),
  "utf8",
);
const directionActions = readFileSync(
  join(
    root,
    "features",
    "campaign-studio",
    "creative-ideation",
    "direction-actions.ts",
  ),
  "utf8",
);
const foundationActions = readFileSync(
  join(
    root,
    "features",
    "campaign-studio",
    "creative-ideation",
    "foundation-actions.ts",
  ),
  "utf8",
);

describe("Creative Foundation Section 5 prerequisites", () => {
  it("defines exactly six active Creative sections", () => {
    expect(creativeFoundationSectionDefinitions.map(({ key }) => key)).toEqual([
      "BIG_IDEA",
      "CAMPAIGN_THEME",
      "BRAND_NARRATIVE",
      "STORYTELLING",
      "MESSAGING_HIERARCHY",
      "CREATIVE_TERRITORIES",
    ]);
    expect(isCreativeFoundationSectionKey("CREATIVE_TERRITORIES")).toBe(true);
    expect(isCreativeFoundationSectionKey("KEY_VISUAL_DIRECTION")).toBe(false);
    expect(isCreativeFoundationSectionKey("TONE_ADAPTATION")).toBe(false);
    expect(isCreativeFoundationSectionKey("PHOTOGRAPHY_DIRECTION")).toBe(false);
  });

  it("uses the active-section guard across current write and Agent paths", () => {
    expect(services).toContain("creativeFoundationSectionDefinitions.map");
    expect(agentActions).toContain("isCreativeFoundationSectionKey(input.sectionKey)");
    expect(directionActions).toContain("isCreativeFoundationSectionKey(input.sectionKey)");
    expect(agentActions).not.toContain("isCreativeBriefSectionKey(input.sectionKey)");
    expect(directionActions).not.toContain("isCreativeBriefSectionKey(input.sectionKey)");
  });

  it("resolves one READY Brain only when all five current inputs are applicable", () => {
    const resolver = migration.slice(
      migration.indexOf(
        "create or replace function public.get_current_applicable_campaign_brain_build",
      ),
      migration.indexOf(
        "create or replace function public.enforce_campaign_creative_active_direction_key",
      ),
    );
    expect(resolver).toContain("build.status = 'READY'");
    expect(resolver).toContain("nullif(btrim(build.vector_store_id), '') is not null");
    expect(resolver).toContain("input.ingestion_status <> 'READY'");
    expect(resolver).toContain("input.openai_file_id");
    expect(resolver).toContain("input.vector_store_file_id");
    expect(resolver).toContain("input.document_version_id is distinct from version.id");
    expect(resolver).toContain("version.is_current = true");
    expect(resolver).toContain("version.review_status <> 'APPROVED'");
    expect(services).toContain('rpc("get_current_applicable_campaign_brain_build"');
    expect(services).toContain("Boolean(applicableBrainBuild)");
  });

  it("keeps human readiness separate from EXPLORED and REFINED", () => {
    expect(migration).toMatch(
      /readiness_state in \('READY_FOR_VISUAL_DEVELOPMENT','STALE'\)/,
    );
    const readinessRpc = migration.slice(
      migration.indexOf(
        "create or replace function public.mark_campaign_creative_direction_ready_atomic",
      ),
      migration.indexOf(
        "create or replace function public.create_campaign_creative_foundation_snapshot_atomic",
      ),
    );
    expect(readinessRpc).toContain("direction.is_selected = true");
    expect(readinessRpc).toContain("p_ready_by");
    expect(readinessRpc).toContain("get_current_applicable_campaign_brain_build");
    expect(foundationActions).toContain(
      "markCreativeDirectionReadyForVisualDevelopmentAction",
    );
    expect(foundationActions.indexOf("requireCampaignStudioPilotUser")).toBeLessThan(
      foundationActions.indexOf("createAdminClient"),
    );
  });

  it("creates an immutable seven-item, versioned, content-addressed snapshot", () => {
    expect(migration).toMatch(
      /create table public\.campaign_creative_foundation_snapshots/,
    );
    expect(migration).toMatch(
      /create table public\.campaign_creative_foundation_snapshot_items/,
    );
    const snapshotRpc = migration.slice(
      migration.indexOf(
        "create or replace function public.create_campaign_creative_foundation_snapshot_atomic",
      ),
      migration.indexOf(
        "create or replace function public.invalidate_campaign_creative_foundation_direction_dependency",
      ),
    );
    expect(snapshotRpc).toContain("v_item_count <> 7");
    expect(snapshotRpc).toContain("v_found_section_keys is distinct from v_section_keys");
    expect(snapshotRpc).toContain("direction.is_selected = true");
    expect(snapshotRpc).toContain("readiness.readiness_state = 'READY_FOR_VISUAL_DEVELOPMENT'");
    expect(snapshotRpc).toContain("brain_input_versions");
    expect(snapshotRpc).toContain("direction_content_hash");
    expect(snapshotRpc).toContain("content_snapshot");
    expect(snapshotRpc).toContain("extensions.digest");
    expect(snapshotRpc).not.toMatch(/update public\.campaign_creative_foundation_snapshot_items/i);
    expect(migration).not.toMatch(
      /grant (?:all|update|delete)[^;]*campaign_creative_foundation_snapshot_items/i,
    );
  });

  it("pins Copilot outputs and snapshots to Brain, rule, prompt, and model provenance", () => {
    expect(migration).toMatch(/create table public\.campaign_creative_agent_runs/);
    expect(migration).toContain("brain_build_id uuid not null");
    expect(migration).toContain("campaign_vector_store_id text not null");
    expect(migration).toContain("prompt_version text not null");
    expect(migration).toContain("rule_version text not null");
    expect(migration).toContain("content text not null");
    expect(migration).toContain(
      "extensions.digest(pg_catalog.convert_to(content, 'UTF8'), 'sha256')",
    );
    expect(agentActions).toContain("currentCreativeFoundationRuleContext");
    expect(agentActions).toContain('.select("version, content, content_hash")');
    expect(agents).toContain("ruleContext.content");
    expect(agentActions).toContain("persistCompletedCreativeAgentRun");
    expect(agentActions).toContain("agent_run_id: agentRunId");
  });

  it("evaluates only a selected Direction or an immutable Foundation Snapshot", () => {
    expect(migration).toContain("target_foundation_snapshot_id uuid");
    expect(migration).toContain("input_direction_content_hash is not null");
    expect(migration).toContain("input_foundation_snapshot_hash is not null");
    expect(migration).toContain(
      "new.input_foundation_snapshot_hash is distinct from v_snapshot.snapshot_hash",
    );
    expect(migration).toContain(
      "Full Evaluator runs require one immutable Foundation Snapshot.",
    );
    expect(agentActions).toContain("currentReadyFoundationSnapshot");
    expect(agents).toContain("minItems: SECTION_KEYS.length");
    expect(agents).toContain("maxItems: SECTION_KEYS.length");
    expect(agentActions).toContain(
      "Approve the current Strategy before asking the Campaign Brain about all Sections.",
    );
    expect(agentActions).toContain("input_foundation_snapshot_hash");
    expect(agentActions).toContain("directionIdsBySection");
  });

  it("downgrades Evaluator findings that lack validated same-run evidence", () => {
    const evidenceValidation = readFileSync(
      "features/campaign-studio/creative-ideation/evaluation-evidence.ts",
      "utf8",
    );
    expect(agentActions).toContain("validateEvaluationEvidence");
    expect(evidenceValidation).toContain(
      'status: "INSUFFICIENT_EVIDENCE"',
    );
    expect(evidenceValidation).toContain(
      "Campaign Brain evidence was not returned for this finding.",
    );
    expect(migration).toContain(
      "Creative Agent evidence is outside the Campaign Brain snapshot.",
    );
    expect(migration).toContain("evidence_status is not null");
  });

  it("marks Foundation dependencies stale without deleting historical snapshots", () => {
    expect(migration).toContain("campaign_creative_directions_invalidate_foundation");
    expect(migration).toContain("campaign_pilot_brain_builds_invalidate_foundation");
    expect(migration).toContain("campaign_pilot_brain_build_inputs_invalidate_foundation");
    expect(migration).toContain("readiness.brain_build_id = v_brain_build_id");
    expect(migration).toContain("snapshot.brain_build_id = v_brain_build_id");
    expect(migration).toContain("campaign_pilot_document_versions_invalidate_foundation");
    expect(migration).toContain("campaign_creative_foundation_rules_invalidate_foundation");
    expect(migration).not.toMatch(
      /delete from public\.campaign_creative_foundation_(?:snapshots|snapshot_items)/i,
    );
  });

  it("forces RLS and restricts new tables and RPCs to the service role", () => {
    for (const table of [
      "campaign_creative_foundation_rule_versions",
      "campaign_creative_agent_runs",
      "campaign_creative_direction_readiness",
      "campaign_creative_foundation_snapshots",
      "campaign_creative_foundation_snapshot_items",
    ]) {
      expect(migration).toContain(`alter table public.${table} enable row level security`);
      expect(migration).toContain(`alter table public.${table} force row level security`);
    }
    expect(migration).toMatch(
      /revoke all on function public\.mark_campaign_creative_direction_ready_atomic[\s\S]*?grant execute on function public\.mark_campaign_creative_direction_ready_atomic[\s\S]*?to service_role/,
    );
    expect(migration).toMatch(
      /revoke all on function public\.create_campaign_creative_foundation_snapshot_atomic[\s\S]*?grant execute on function public\.create_campaign_creative_foundation_snapshot_atomic[\s\S]*?to service_role/,
    );
  });
});
