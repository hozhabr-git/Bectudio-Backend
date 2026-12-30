import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, describe, expect, it } from "vitest";
import approvedManifest from "@/docs/rules/06_execution_asset_manifest.json";

import {
  assessEvaluator6Gate,
  deriveEvaluator6Status,
  validateEvaluator6EvidenceRefs,
  type Evaluator6Finding,
  type Evaluator6GateInput,
} from "@/features/campaign-studio/proposal-builder/evaluator-6-contract";
import {
  evaluator6PromptVersion,
  evaluator6RuleContentHash,
  evaluator6RuleVersion,
  hasApprovedEvaluator6RuleManifest,
} from "@/features/campaign-studio/proposal-builder/evaluator-6-rule-manifest";
import { resolveEvaluator6VectorStores } from "@/features/campaign-studio/proposal-builder/evaluator-6-vector-stores";

const root = process.cwd();
const evaluator = readFileSync(
  resolve(
    root,
    "features/campaign-studio/proposal-builder/evaluator-6.ts",
  ),
  "utf8",
);
const scope = readFileSync(
  resolve(
    root,
    "features/campaign-studio/proposal-builder/evaluator-6-scope.ts",
  ),
  "utf8",
);
const upload = readFileSync(
  resolve(
    root,
    "features/campaign-studio/proposal-builder/execution-assets.ts",
  ),
  "utf8",
);
const migration = readFileSync(
  resolve(
    root,
    "supabase/migrations/20260811145912_campaign_execution_asset_evaluator_6.sql",
  ),
  "utf8",
);
const revisionPersistence = readFileSync(
  resolve(
    process.cwd(),
    "features/campaign-studio/proposal-builder/execution-asset-revisions.ts",
  ),
  "utf8",
);
const ruleGuardMigration = readFileSync(
  resolve(
    root,
    "supabase/migrations/20260811210000_require_approved_evaluator_6_rules.sql",
  ),
  "utf8",
);
const ruleActivationMigration = readFileSync(
  resolve(
    root,
    "supabase/migrations/20260813005141_activate_approved_evaluator_6_rules.sql",
  ),
  "utf8",
);
const creationRpcSecurityMigration = readFileSync(
  resolve(
    root,
    "supabase/migrations/20260813013539_secure_execution_asset_creation_rpc.sql",
  ),
  "utf8",
);
const uploadSecurity = readFileSync(
  resolve(
    root,
    "features/campaign-studio/proposal-builder/execution-asset-upload.ts",
  ),
  "utf8",
);
const ruleProvisioning = readFileSync(
  resolve(root, "scripts/provision-evaluator-6-rules.mjs"),
  "utf8",
);
const inferredRulePath = resolve(
  root,
  "docs/rules/06_execution_asset_evaluator_rubric.md",
);
const evaluatorBody = evaluator.slice(
  evaluator.indexOf("export async function evaluateCampaignExecutionAsset"),
);

const readyGate: Evaluator6GateInput = {
  campaignBrain: "READY",
  foundation: "READY",
  artDirection: "READY",
  keyVisualSelection: "READY",
  moodboard: "READY",
  rules: "READY",
  assetRightsStatus: "OWNED",
  provenanceComplete: true,
  assetLifecycle: "DRAFT",
  dependencySnapshotMatches: true,
};

afterEach(() => {
  delete process.env.OPENAI_PROPOSAL_EVALUATOR_RULES_VECTOR_STORE_ID;
});

describe("Evaluator 6 execution Asset gate", () => {
  it.each([
    [
      { campaignBrain: "MISSING" },
      "MISSING_CAMPAIGN_BRAIN",
    ],
    [{ foundation: "STALE" }, "STALE_FOUNDATION"],
    [{ artDirection: "NOT_READY" }, "ART_DIRECTION_NOT_READY"],
    [{ moodboard: "MISSING" }, "MISSING_CONFIRMED_MOODBOARD"],
    [{ assetRightsStatus: "RESTRICTED" }, "INVALID_ASSET_RIGHTS"],
    [{ rules: "MISSING" }, "EVALUATOR_6_RULES_UNAVAILABLE"],
  ] as const)("returns a typed BLOCK for %j", (patch, code) => {
    expect(assessEvaluator6Gate({ ...readyGate, ...patch })).toMatchObject({
      state: "BLOCK",
      code,
    });
  });

  it("allows the evaluator only for exact current dependencies", () => {
    expect(assessEvaluator6Gate(readyGate)).toEqual({ state: "READY" });
    expect(evaluatorBody.indexOf('if (gate.state === "BLOCK")')).toBeLessThan(
      evaluatorBody.indexOf("getOpenAIClientForCampaign(scope.campaignId)"),
    );
    expect(evaluatorBody).toContain("client.responses.create");
    expect(evaluatorBody).toContain("returnPreflightBlock");
    expect(evaluatorBody).not.toContain("persistBlockedRun");
    expect(evaluatorBody.indexOf("returnPreflightBlock")).toBeLessThan(
      evaluatorBody.indexOf("createRun(asset"),
    );
  });

  it("uses one existing Campaign Brain store and one dedicated rule store", () => {
    process.env.OPENAI_PROPOSAL_EVALUATOR_RULES_VECTOR_STORE_ID = "vs-rules";
    expect(resolveEvaluator6VectorStores("vs-campaign")).toEqual({
      campaignVectorStoreId: "vs-campaign",
      ruleVectorStoreId: "vs-rules",
      vectorStoreIds: ["vs-campaign", "vs-rules"],
    });
    expect(resolveEvaluator6VectorStores("vs-rules")).toBeNull();
    expect(scope).not.toContain("vectorStores.create");
    expect(evaluator).not.toContain("vectorStores.create");
    expect(ruleProvisioning).toContain("store.metadata?.manifest_hash === manifestHash");
    expect(ruleProvisioning).toContain("client.vectorStores.files.update(document.id");
    expect(ruleProvisioning).toContain("document.hash === expectedDocuments[index].hash");
    expect(ruleProvisioning).toContain('document.status === "completed"');
    expect(ruleProvisioning).toContain("client.vectorStores.delete(store.id)");
  });

  it("fails closed until an authoritative Section 6 rule package is approved", () => {
    expect(
      hasApprovedEvaluator6RuleManifest({
        authority: "DRAFT",
        evaluator: "EVALUATOR_6",
        sections: ["03", "04", "05", "05_5", "06"],
        documents: ["unapproved.md"],
      }, {
        vectorStoreId: "vs_rules",
        ruleVersion: evaluator6RuleVersion,
        ruleContentHash: evaluator6RuleContentHash,
        promptVersion: evaluator6PromptVersion,
      }),
    ).toBe(false);
    expect(
      hasApprovedEvaluator6RuleManifest(
        { ...approvedManifest, vectorStoreId: "vs_rules" },
        {
          vectorStoreId: "vs_rules",
          ruleVersion: evaluator6RuleVersion,
          ruleContentHash: evaluator6RuleContentHash,
          promptVersion: evaluator6PromptVersion,
        },
      ),
    ).toBe(true);
    expect(
      hasApprovedEvaluator6RuleManifest(
        {
          ...approvedManifest,
          vectorStoreId: "vs_rules",
          documents: approvedManifest.documents.map((document, index) =>
            index === 0 ? { ...document, hash: "0".repeat(64) } : document,
          ),
        },
        {
          vectorStoreId: "vs_rules",
          ruleVersion: evaluator6RuleVersion,
          ruleContentHash: evaluator6RuleContentHash,
          promptVersion: evaluator6PromptVersion,
        },
      ),
    ).toBe(false);
    expect(migration).not.toContain(
      "insert into public.campaign_execution_asset_rule_versions",
    );
    expect(migration).not.toContain("'evaluator-6-v1'");
    expect(existsSync(inferredRulePath)).toBe(false);
    expect(ruleGuardMigration).toContain("set is_current = false");
    expect(ruleGuardMigration).toContain(
      "campaign_execution_rule_current_requires_approved_manifest",
    );
    expect(ruleGuardMigration).toContain(
      "nullif(btrim(vector_store_id), '') is not null",
    );
    expect(scope).toContain(
      "rule.vector_store_id !== vectorStores.ruleVectorStoreId",
    );
    expect(ruleActivationMigration).toContain(
      "activate_approved_evaluator_6_rules",
    );
    expect(ruleActivationMigration).toContain(evaluator6RuleContentHash);
    for (const criterion of [
      "STRATEGIC_ALIGNMENT",
      "MEDIA_FIT",
      "CREATIVE_FOUNDATION_ALIGNMENT",
      "ART_DIRECTION_ALIGNMENT",
      "KEY_VISUAL_CONTINUITY",
      "SEMANTIC_FITNESS",
      "MESSAGE_ACCURACY",
      "COMPOSITION_LEGIBILITY",
      "PRODUCTION_FEASIBILITY",
      "RIGHTS_PROVENANCE",
    ]) {
      expect(ruleActivationMigration).toContain(criterion);
    }
    expect(ruleActivationMigration).not.toMatch(/vs_[A-Za-z0-9]{8,}/);
  });
});

describe("Evaluator 6 evidence and authority", () => {
  const alignedFinding: Evaluator6Finding = {
    criterionId: "STRATEGIC_ALIGNMENT",
    status: "ALIGNED",
    evidenceRefs: ["asset:asset-1", "file-1"],
    impact: "The execution remains consistent with the approved strategy.",
    explanation: "The exact Asset and retrieved Campaign source agree.",
  };

  it("accepts ALIGNED findings only with allowlisted exact-run evidence", () => {
    const findings = validateEvaluator6EvidenceRefs(
      [alignedFinding],
      [
        {
          id: "asset:asset-1",
          kind: "ASSET",
          filename: "Asset",
          score: null,
        },
        {
          id: "file-1",
          kind: "RETRIEVAL",
          filename: "Campaign Strategy",
          score: 0.9,
        },
      ],
    );
    expect(deriveEvaluator6Status(findings)).toBe("ALIGNED");
    expect(evaluatorBody).toContain(
      "complete_campaign_execution_asset_evaluation_atomic",
    );
    expect(evaluatorBody).not.toContain("parsed.status !== status");
    expect(evaluatorBody).toContain("const status = deriveEvaluator6Status(findings)");
    expect(evaluator).toContain("estimatedCostCents");
    expect(evaluatorBody).toContain("reserveRunUsage");
    expect(evaluatorBody).toContain("recordRunUsage");
    expect(evaluatorBody).toContain("usageId");
    expect(evaluatorBody).toContain("max_output_tokens: 8_000");
    expect(evaluator).toContain("providerResponseId");
    expect(revisionPersistence).toContain(
      "p_provider_response_id: input.providerResponseId",
    );
    expect(evaluatorBody).toContain("settledUsage");
    expect(evaluatorBody).toContain("blockRunningRun(");
    expect(migration).toContain(
      "Evaluator 6 evidence references are not allowlisted.",
    );
  });

  it("rejects an evidence reference invented by the model", () => {
    expect(() =>
      validateEvaluator6EvidenceRefs(
        [{ ...alignedFinding, evidenceRefs: ["invented-file-id"] }],
        [
          {
            id: "file-1",
            kind: "RETRIEVAL",
            filename: "Campaign Strategy",
            score: 0.9,
          },
        ],
      ),
    ).toThrow(/outside the exact run allowlist/);
  });

  it("evaluates only and cannot generate or finalize an Asset", () => {
    expect(evaluatorBody).not.toContain("generateImage");
    expect(evaluatorBody).not.toContain("images.generate");
    expect(evaluatorBody).not.toContain("FINALIZED_FOR_PROPOSAL");
    const completionFunction = migration.slice(
      migration.indexOf(
        "create or replace function public.complete_campaign_execution_asset_evaluation_atomic",
      ),
      migration.indexOf(
        "create or replace function public.create_campaign_execution_asset_version_atomic",
      ),
    );
    expect(completionFunction).not.toMatch(/set\s+lifecycle_state\s*=/i);
    expect(completionFunction).toContain("evaluation_state = p_status");
  });

  it("keeps OPENAI_API_KEY on the existing server-only client boundary", () => {
    expect(evaluator.startsWith('import "server-only"')).toBe(true);
    expect(upload.startsWith('import "server-only"')).toBe(true);
    expect(evaluator).toContain("getOpenAIClient");
    expect(evaluator).not.toContain("OPENAI_API_KEY");
    expect(upload).not.toContain("OPENAI_API_KEY");
  });
});

describe("Phase 6A persistence and security", () => {
  it("contains Asset creation authority inside the service-role RPC", () => {
    expect(creationRpcSecurityMigration).toMatch(
      /alter function public\.create_campaign_execution_asset_version_atomic\([\s\S]*?\) security definer;/,
    );
    expect(creationRpcSecurityMigration).toContain(
      ") set search_path = pg_catalog, public;",
    );
    expect(creationRpcSecurityMigration).toContain(
      ") from public, anon, authenticated, authenticator;",
    );
    expect(creationRpcSecurityMigration).toContain(
      ") to service_role;",
    );
    expect(creationRpcSecurityMigration).not.toMatch(
      /grant\s+(select|insert|update|delete)\s+on\s+/i,
    );
  });

  it("keeps exact execution Asset versions immutable", () => {
    expect(migration).toContain(
      "Campaign execution Asset versions are immutable.",
    );
    expect(migration).toContain("Evaluator 6 rule versions are immutable.");
    expect(migration).toContain(
      "campaign_execution_assets_chain_version_key",
    );
    expect(migration).not.toContain(
      "delete from public.campaign_execution_assets",
    );
  });

  it("marks preserved versions stale when pinned dependencies change", () => {
    expect(migration).toContain("CAMPAIGN_BRAIN_CHANGED");
    expect(migration).toContain("FOUNDATION_CHANGED");
    expect(migration).toContain("ART_DIRECTION_CHANGED");
    expect(migration).toContain("KEY_VISUAL_SELECTION_CHANGED");
    expect(migration).toContain("MOODBOARD_CHANGED");
    expect(migration).toContain("EVALUATOR_6_RULES_CHANGED");
    expect(migration).toContain("A stale Campaign execution Asset cannot be restored.");
  });

  it("validates and canonicalizes private image uploads and denies cross-Campaign Asset access", () => {
    expect(upload).toContain("validateAndCanonicalizeExecutionAssetUpload");
    expect(upload).toContain("uploadAgentImagePng");
    expect(uploadSecurity).toContain('".png"');
    expect(uploadSecurity).toContain('".jpg"');
    expect(uploadSecurity).toContain('".webp"');
    expect(uploadSecurity).toContain("hasSignature");
    expect(uploadSecurity).toContain("limitInputPixels");
    expect(uploadSecurity).toContain('createHash("sha256")');
    expect(upload).not.toContain("generateImage");
    expect(evaluator).toContain(
      '.eq("campaign_pilot_id", campaignId)',
    );
    expect(evaluatorBody).toContain('code: "CROSS_CAMPAIGN_ASSET"');
    expect(migration).toContain("force row level security");
    expect(migration).not.toMatch(
      /grant\s+(select|insert|update|delete)[^;]+to\s+(anon|authenticated)/i,
    );
  });
});
