import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(process.cwd());
const migration = readFileSync(resolve(root, "supabase/migrations/20260810092519_campaign_art_direction_agents.sql"), "utf8");
const implementation = readFileSync(resolve(root, "features/campaign-studio/visual-development/art-direction.ts"), "utf8");
const foundationMigration = readFileSync(resolve(root, "supabase/migrations/20260809162052_campaign_creative_foundation_prerequisites.sql"), "utf8");

describe("campaign Art Direction agents", () => {
  it("requires a complete seven-direction Foundation Snapshot", () => {
    expect(foundationMigration).toContain("v_item_count <> 7");
    expect(implementation).toContain("creativeFoundationSectionDefinitions.length");
    expect(implementation).toContain("The Approved Strategy is incomplete.");
  });

  it("pins a versioned Art Direction to the exact Brain and Foundation Snapshot", () => {
    expect(migration).toContain("foundation_snapshot_id uuid not null");
    expect(migration).toContain("foundation_snapshot_hash text not null");
    expect(migration).toContain("brain_build_id uuid not null");
    expect(migration).toContain("campaign_vector_store_id text not null");
    expect(migration).toContain("create_campaign_art_direction_draft_atomic");
    expect(implementation).toContain("p_foundation_snapshot_hash: scope.foundationSnapshotHash");
  });

  it("uses the existing Campaign Brain vector store and never creates one", () => {
    expect(implementation).toContain("getCurrentApplicableCampaignBrainBuild");
    expect(implementation).toContain('visualAgentVectorStoreIds(kind === "GENERATOR" ? "BRAINSTORMER" : "EVALUATOR", scope.vectorStoreId)');
    expect(implementation).toContain('visualAgentVectorStoreIds("BRAINSTORMER", scope.vectorStoreId)');
    expect(implementation).toContain("export async function structureUserArtDirection");
    expect(implementation).not.toContain("vectorStores.create");
  });

  it("retries incomplete structured output with a larger output budget", () => {
    expect(implementation).toContain('response.status === "incomplete"');
    expect(implementation).toContain('reason === "max_output_tokens"');
    expect(implementation).toContain("createResponse(6_000)");
    expect(implementation).toContain('reasoning: { effort: "low"');
  });

  it("structures user-authored Visual Language without saving an artifact", () => {
    const structurer = implementation.slice(
      implementation.indexOf("export async function structureUserArtDirection"),
      implementation.indexOf("export async function generateArtDirection"),
    );
    expect(structurer).toContain("structureResponse");
    expect(structurer).toContain("normalizeArtDirectionContent");
    expect(structurer).not.toContain("create_campaign_art_direction_draft_atomic");
  });

  it("keeps evaluation independent and cannot overwrite or ready an Art Direction", () => {
    const evaluator = implementation.slice(implementation.indexOf("export async function evaluateArtDirection"), implementation.indexOf("export async function markArtDirectionReadyForKeyVisuals"));
    expect(evaluator).toContain("campaign_art_direction_evaluations");
    expect(evaluator).not.toContain("campaign_art_directions\").update");
    expect(evaluator).not.toContain("previous_response_id");
    expect(migration).toContain("ALIGNED', 'NEEDS_ATTENTION', 'INSUFFICIENT_EVIDENCE");
  });

  it("requires a useful analysis even when the Visual Language is aligned", () => {
    expect(implementation).toContain(
      'findings: { type: "array", minItems: 3, maxItems: 6',
    );
    expect(implementation).toContain(
      "including evidence-grounded strengths when the work is aligned",
    );
    expect(implementation).toContain(
      "Never invent a weakness merely to fill the findings.",
    );
  });

  it("has a human-only ready gate and rejects stale Art Directions", () => {
    expect(implementation).toContain("requireCampaignStudioPilotUser");
    expect(implementation).toContain("mark_campaign_art_direction_ready_for_key_visuals_atomic");
    expect(migration).toContain("A stale Art Direction cannot become ready.");
    expect(migration).toContain("FOUNDATION_SNAPSHOT_STALE");
  });

  it("does not create separate Visual Direction or Photography Direction artifacts", () => {
    expect(migration).not.toContain("create table public.campaign_visual_directions");
    expect(migration).not.toContain("create table public.campaign_photography_directions");
  });
});
