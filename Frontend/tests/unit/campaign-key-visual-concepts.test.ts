import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const source = readFileSync(
  resolve(
    root,
    "features/campaign-studio/visual-development/key-visual-concepts.ts",
  ),
  "utf8",
);
const migration = readFileSync(
  resolve(
    root,
    "supabase/migrations/20260810131500_campaign_key_visual_concepts.sql",
  ),
  "utf8",
);
const alignedSelectionMigration = readFileSync(
  resolve(
    root,
    "supabase/migrations/20260827143000_require_aligned_key_visual_selection.sql",
  ),
  "utf8",
);

describe("Key Visual Concepts backend contract", () => {
  it("blocks unless Brain, Foundation, and exact ready Art Direction are current", () => {
    expect(source).toContain("getCurrentApplicableCampaignBrainBuild");
    expect(source).toContain('art.status !== "READY_FOR_KEY_VISUALS"');
    expect(source).toContain('snapshot.status !== "READY"');
    expect(migration).toContain(
      "An exact READY_FOR_KEY_VISUALS Art Direction is required.",
    );
  });

  it("routes text generation and vision evaluation but blocks unsupported image editing", () => {
    expect(source).toContain('route === "IMAGE_TO_IMAGE"');
    expect(source).toContain('code: "IMAGE_EDIT_UNSUPPORTED"');
    expect(source).not.toContain("images.edit");
    expect(source).toContain('route: "TEXT_TO_IMAGE" as const');
    expect(source).toContain('route: "VISION_EVALUATE" as const');
  });

  it("pins Campaign Brain lineage without leaking direct retrieval into downstream agents", () => {
    const planner = source.slice(
      source.indexOf("async function planConcept"),
      source.indexOf("async function persistCandidate"),
    );
    const evaluator = source.slice(
      source.indexOf("export async function evaluateKeyVisualConcept"),
      source.indexOf("export async function selectKeyVisualForMoodboard"),
    );
    expect(planner).not.toContain("visualAgentVectorStoreIds");
    expect(evaluator).not.toContain("visualAgentVectorStoreIds");
    expect(source).not.toContain("vectorStores.create");
    expect(migration).toContain("campaign_vector_store_id text not null");
  });

  it("can plan a Key Visual from the ready context without a manual description", () => {
    const planner = source.slice(
      source.indexOf("async function planConcept"),
      source.indexOf("async function persistCandidate"),
    );
    expect(source).toContain("defaultKeyVisualIntent");
    expect(planner).toContain('"VISUAL_DEVELOPMENT_KEY_VISUAL_GENERATOR"');
    expect(planner).toContain("Ready Visual Language (controlling reference)");
    expect(planner).toContain("senior Art Director");
    expect(planner).not.toContain("Approved Strategy:");
    expect(planner).not.toContain("Campaign Brain evidence");
    expect(planner).not.toContain('type: "file_search"');
    expect(source).toContain("let response = await createPlanResponse(4_000)");
    expect(source).toContain("response = await createPlanResponse(6_400)");
    expect(source).toContain('reasoning: { effort: "low" }');
    expect(source).toContain("responseOutputText(response)");
    expect(source).toContain('"KEY_VISUAL_PLAN_UNREADABLE"');
    expect(source).not.toContain(
      '"Describe the Key Visual concept to develop."',
    );
  });

  it("constrains generated images to general-audience commercial imagery", () => {
    expect(source).toContain("general-audience commercial imagery");
    expect(source).toContain("sexually suggestive poses");
    expect(source).toContain('"KEY_VISUAL_SAFETY"');
    expect(source).toContain("Try a different direction or upload an image.");
    expect(source).toContain("unbranded master visual");
    expect(source).toContain("no readable text, letters, digits, logos, CTA");
    expect(source).toContain("Iran-compatible urban forms");
  });

  it("persists immutable candidates, exact dependencies, assets, provenance, rights, and Vision Manifests", () => {
    for (const field of [
      "foundation_snapshot_hash",
      "art_direction_version",
      "art_direction_content_hash",
      "concept_chain_id",
      "parent_key_visual_concept_id",
      "vision_manifest",
      "manifest_hash",
      "rights_status",
      "provenance",
    ])
      expect(migration).toContain(field);
    for (const field of [
      "asset_id",
      "hash",
      "mime",
      "dimensions",
      "parent_ids",
      "subject_structure",
      "material_texture",
      "palette",
      "lighting",
      "composition_framing",
      "typography_ocr",
      "pattern_visual_language",
      "mood_narrative",
      "evidence",
      "model_version",
    ])
      expect(migration).toContain(`'${field}'`);
    expect(migration).toContain("Key Visual Concept versions are immutable.");
  });

  it("validates private PNG ownership, size, dimensions, hash, and campaign-scoped storage", () => {
    expect(source).toContain("validateSecureUpload");
    expect(source).toContain('createHash("sha256")');
    expect(source).toContain('metadata.format !== "png"');
    expect(source).toContain("Cross-campaign asset access was blocked.");
    expect(migration).toContain(
      "campaign_key_visual_concepts_asset_campaign_fk",
    );
    expect(migration).toContain("agent-images");
    expect(source).toContain("const maxUploadedVisualBytes = 10 * 1024 * 1024");
  });

  it("preserves a valid upload when optional model metadata is unreadable", () => {
    const uploadAnalyzer = source.slice(
      source.indexOf(
        "export async function analyzeAndRegisterUploadedKeyVisualConcept",
      ),
      source.indexOf("export async function evaluateKeyVisualConcept"),
    );
    expect(source).toContain("function uploadedKeyVisualFallbackPlan");
    expect(source).toContain(
      "otherwise-valid structured JSON in explanatory text",
    );
    expect(uploadAnalyzer).toContain("createAnalysisResponse(3_200)");
    expect(uploadAnalyzer).toContain("createAnalysisResponse(5_000)");
    expect(uploadAnalyzer).toContain('analysisMode = "MODEL_ANALYZED"');
    expect(uploadAnalyzer).toContain("analyzer_mode: analysisMode");
    expect(source).toContain("Independent pixel-level evaluation is required.");
  });

  it("evaluates pixels independently and removes a no-longer-aligned selection", () => {
    const evaluator = source.slice(
      source.indexOf("export async function evaluateKeyVisualConcept"),
      source.indexOf("export async function selectKeyVisualForMoodboard"),
    );
    expect(evaluator).toContain("campaign_key_visual_evaluations");
    expect(evaluator).not.toContain("generateImage(");
    expect(evaluator).toContain("claim and locality integrity");
    expect(evaluator).toContain(
      "do not penalize the absence of readable locality proof",
    );
    expect(evaluator).toContain("proof-ready visual structure");
    expect(evaluator).toContain("validateEvaluationOutput");
    expect(source).toContain("minItems: 4");
    expect(source).toContain("maxItems: 4");
    expect(source).toContain(
      "Key Visual evaluation verdict conflicts with its findings.",
    );
    expect(evaluator).toContain('parsed.status !== "ALIGNED"');
    expect(evaluator).toContain(
      "select_campaign_key_visual_for_moodboard_atomic",
    );
    expect(evaluator).not.toContain("READY_FOR");
  });

  it("requires an aligned pixel-level evaluation before Moodboard selection", () => {
    expect(alignedSelectionMigration).toContain(
      "v_candidate.evaluation_state <> 'ALIGNED'",
    );
    expect(alignedSelectionMigration).toContain(
      "A fully aligned pixel-level Key Visual evaluation is required before Moodboard selection.",
    );
  });

  it("uses the Visual Language as the controlling reference under senior Art Director supervision", () => {
    const evaluator = source.slice(
      source.indexOf("export async function evaluateKeyVisualConcept"),
      source.indexOf("export async function selectKeyVisualForMoodboard"),
    );
    expect(evaluator).toContain('"VISUAL_DEVELOPMENT_EVALUATOR"');
    expect(evaluator).toContain("independent senior Art Director");
    expect(evaluator).toContain(
      "Ready Visual Language (controlling reference)",
    );
    expect(evaluator).not.toContain("Approved Strategy:");
    expect(evaluator).not.toContain('tool_choice: { type: "file_search" }');
  });

  it("passes the complete Visual Language to image generation and performs one bounded evaluator-guided correction", () => {
    expect(source).toContain("NON-NEGOTIABLE CONTROLLING VISUAL LANGUAGE");
    expect(source).toContain("VISIBLE SYSTEM REQUIREMENTS");
    expect(source).toContain(
      "a logo placed once on a generic object is not sufficient",
    );
    expect(source).toContain("generateAlignedKeyVisualConcept");
    expect(source).toContain("const maxAttempts = 2");
    expect(source).toContain("keyVisualCorrectionFeedback(evaluation)");
    expect(source).toContain('evaluation.status === "ALIGNED"');
  });

  it("retries only unreadable evaluator output before preserving a failed run", () => {
    const evaluator = source.slice(
      source.indexOf("export async function evaluateKeyVisualConcept"),
      source.indexOf("export async function selectKeyVisualForMoodboard"),
    );
    expect(source).toContain("function responseOutputText");
    expect(source).toContain("output_parsed?: unknown");
    expect(source).toContain("JSON.stringify(row.output_parsed)");
    expect(source).toContain(
      "OpenAI returned an empty Key Visual structured output.",
    );
    expect(evaluator).toContain("exactly four concise findings");
    expect(evaluator).toContain("let response = await evaluate(2_400)");
    expect(evaluator).toContain("response = await evaluate(4_000)");
    expect(evaluator).toContain(
      "if (error instanceof DomainError) throw error",
    );
    expect(evaluator).toContain('"KEY_VISUAL_EVALUATION_UNREADABLE"');
  });

  it("requires human authorization for selection and supports multiple selected candidates", () => {
    expect(source).toContain("Human-authenticated selection");
    expect(source).toContain("requireCampaignStudioPilotUser");
    expect(migration).toContain("campaign_key_visual_selection_events");
    expect(migration).not.toContain("one_selected_key_visual");
    expect(migration).not.toContain(
      "selected_for_moodboard) where selected_for_moodboard",
    );
  });

  it("stales candidates when their ready Art Direction becomes stale without deleting history", () => {
    expect(migration).toContain(
      "campaign_art_directions_invalidate_key_visuals",
    );
    expect(migration).toContain("ART_DIRECTION_STALE");
    expect(migration).not.toContain(
      "delete from public.campaign_key_visual_concepts",
    );
  });

  it("uses explicit service-role grants with forced RLS", () => {
    expect(migration).toContain("force row level security");
    expect(migration).toContain("to service_role");
    expect(migration).not.toMatch(
      /grant\s+(select|insert|update|delete)[^;]+to\s+(anon|authenticated)/i,
    );
  });
});
