import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const source = readFileSync(resolve(root, "features/campaign-studio/visual-development/key-visual-moodboard.ts"), "utf8");
const migration = readFileSync(resolve(root, "supabase/migrations/20260810134500_campaign_key_visual_moodboards.sql"), "utf8");
const compositeMigration = readFileSync(resolve(root, "supabase/migrations/20260810152550_campaign_moodboard_composite_image.sql"), "utf8");
const humanApprovalMigration = readFileSync(resolve(root, "supabase/migrations/20260818113000_allow_human_confirmed_key_visuals_for_moodboard.sql"), "utf8");
const alignedApprovalMigration = readFileSync(resolve(root, "supabase/migrations/20260827153000_require_aligned_moodboard_approval.sql"), "utf8");

describe("Key Visual Moodboard backend contract", () => {
  it("blocks without current Foundation, ready Art Direction, and selected active Key Visuals", () => {
    expect(source).toContain('snapshot.status !== "READY"');
    expect(source).toContain('art.status !== "READY_FOR_KEY_VISUALS"');
    expect(source).toContain('eq("selected_for_moodboard", true)');
    expect(source).toContain("At least one valid human-selected Key Visual is required.");
    expect(migration).toContain("The exact current human-selected Key Visual set is required.");
  });

  it("pins exact Brain, Foundation, Art Direction, and selected candidate versions", () => {
    for (const field of ["brain_build_id", "campaign_vector_store_id", "foundation_snapshot_id", "foundation_snapshot_hash", "art_direction_id", "art_direction_version", "art_direction_content_hash", "selected_key_visual_concept_ids", "selected_key_visual_selection_versions"]) expect(migration).toContain(field);
    expect(source).toContain("selection_version: candidate.selectionVersion");
    expect(source).toContain("manifest_hash: candidate.manifestHash");
  });

  it("excludes unselected, stale, unrelated, and raw chat inputs", () => {
    expect(source).toContain('eq("status", "ACTIVE")');
    expect(source).toContain('eq("selected_for_moodboard", true)');
    expect(source).toContain("Selected Key Visual assets are incomplete or cross-campaign.");
    expect(source).not.toContain("campaign_creative_messages");
    expect(source).not.toContain("vectorStores.create");
  });

  it("keeps board and item versions immutable and independently identifiable", () => {
    expect(migration).toContain("Moodboard versions are immutable.");
    expect(migration).toContain("Moodboard items are immutable.");
    expect(migration).toContain("item_chain_id uuid not null");
    expect(migration).toContain("parent_item_id uuid");
    expect(migration).toContain("board_chain_id uuid not null");
    expect(migration).toContain("parent_moodboard_id uuid");
  });

  it("brainstorms from Visual Language and the actual selected Key Visual pixels", () => {
    const generator = source.slice(source.indexOf("export async function generateKeyVisualMoodboard"), source.indexOf("export async function registerUploadedKeyVisualMoodboard"));
    expect(generator).toContain('"VISUAL_DEVELOPMENT_MOODBOARD_GENERATOR"');
    expect(generator).toContain("Ready Visual Language (controlling reference)");
    expect(generator).toContain("Human-selected Key Visual reference");
    expect(generator).toContain('type: "input_image" as const');
    expect(generator).toContain("candidate.assetId");
    expect(generator).toContain("inputReferences: references");
    expect(generator).not.toContain("Approved Strategy:");
    expect(generator).not.toContain("Selected Key Visuals:");
    expect(generator).not.toContain('type: "file_search"');
  });

  it("supports item and board Vision evaluation without approving or generating", () => {
    const evaluator = source.slice(source.indexOf("export async function evaluateKeyVisualMoodboard"), source.indexOf("export async function markKeyVisualMoodboardReadyForProposal"));
    expect(evaluator).toContain('scope: "ITEM" | "BOARD"');
    expect(evaluator).toContain("campaign_key_visual_moodboard_evaluations");
    expect(evaluator).not.toContain("generateImage(");
    expect(evaluator).not.toContain("READY_FOR_PROPOSAL");
  });

  it("evaluates only from the Visual Language and selected Key Visual images", () => {
    const evaluator = source.slice(source.indexOf("export async function evaluateKeyVisualMoodboard"), source.indexOf("export async function markKeyVisualMoodboardReadyForProposal"));
    expect(evaluator).toContain('"VISUAL_DEVELOPMENT_EVALUATOR"');
    expect(evaluator).toContain("independent senior Art Director");
    expect(evaluator).toContain("Ready Visual Language (controlling reference)");
    expect(evaluator).toContain("Selected Key Visual reference");
    expect(evaluator).toContain("candidate.assetId");
    expect(evaluator).not.toContain("Approved Strategy:");
    expect(evaluator).not.toContain("board.board_manifest");
    expect(evaluator).not.toContain('tool_choice: { type: "file_search" }');
  });

  it("keeps READY_FOR_PROPOSAL human-only with exact dependency and rights checks", () => {
    expect(source).toContain("Human-authenticated readiness gate");
    expect(source).toContain("requireCampaignStudioPilotUser");
    expect(migration).toContain("mark_campaign_key_visual_moodboard_ready_for_proposal_atomic");
    expect(migration).toContain("Moodboard selection, assets, provenance, or rights are no longer valid.");
    expect(migration).toContain("from public,anon,authenticated");
  });

  it("lets the human approve a completed Moodboard without treating Key Visual evaluation as an approval gate", () => {
    expect(humanApprovalMigration).toContain("selected_for_moodboard and rights_status");
    expect(humanApprovalMigration).not.toContain("evaluation_state='ALIGNED'");
    expect(humanApprovalMigration).toContain("v_board.evaluation_state not in ('ALIGNED','NEEDS_ATTENTION')");
  });

  it("requires the Moodboard's own latest evaluation to be ALIGNED before human approval", () => {
    expect(alignedApprovalMigration).toContain("v_board.evaluation_state <> 'ALIGNED'");
    expect(alignedApprovalMigration).toContain("Only an ALIGNED Moodboard can be approved for Proposal.");
    expect(alignedApprovalMigration).toContain("selected_for_moodboard and rights_status");
  });

  it("keeps generated Moodboard rasters free of readable copy and fabricated proof", () => {
    expect(source).toContain("Render no readable words, letters, digits, logos, CTA, claims");
    expect(source).toContain("fabricated proof");
    expect(source).toContain("Indicate typography only with abstract non-linguistic blocks and lines");
  });

  it("stales boards when selection or selected parent state changes without deleting history", () => {
    expect(migration).toContain("campaign_key_visual_concepts_invalidate_moodboards");
    expect(migration).toContain("SELECTED_KEY_VISUAL_STALE");
    expect(migration).toContain("SELECTED_KEY_VISUAL_SET_CHANGED");
    expect(migration).not.toContain("delete from public.campaign_key_visual_moodboards");
  });

  it("generates the moodboard composite on the preferred Higgsfield image model", () => {
    expect(source).toContain("generateImage({");
    expect(source).not.toContain("providerRoute");
    expect(source).toContain("provider: generated.provider");
    expect(source).toContain("inputReferences: references");
    expect(source).toContain('aspectRatio: "16:9"');
    expect(source).toContain('source_kind: "GENERATED_IMAGE"');
    for (const term of ["Architecture", "Graphic", "Stationery", "Digital", "Product", "Packaging", "Promotional Items", "Fashion"]) {
      expect(source).toContain(term);
    }
    expect(compositeMigration).toContain("create_campaign_key_visual_moodboard_composite_atomic");
    expect(compositeMigration).toContain("count(*)=1");
  });

  it("uses explicit service-role grants with forced RLS", () => {
    expect(migration).toContain("force row level security");
    expect(migration).toContain("to service_role");
    expect(migration).not.toMatch(/grant\s+(select|insert|update|delete)[^;]+to\s+(anon|authenticated)/i);
  });
});
