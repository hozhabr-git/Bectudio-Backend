export const evaluator6Statuses = [
  "ALIGNED",
  "NEEDS_ATTENTION",
  "INSUFFICIENT_EVIDENCE",
] as const;

export type Evaluator6Status = (typeof evaluator6Statuses)[number];

export const evaluator6AcceptableRights = [
  "OWNED",
  "LICENSED",
  "CLEARED",
  "PROVIDER_TERMS",
] as const;

export type Evaluator6RightsStatus =
  | (typeof evaluator6AcceptableRights)[number]
  | "UNKNOWN"
  | "RESTRICTED";

export type CampaignExecutionAssetOrigin =
  | "UPLOADED"
  | "GENERATED"
  | "EDITED";

export type CampaignExecutionAssetLifecycle =
  | "DRAFT"
  | "FINALIZED_FOR_PROPOSAL"
  | "STALE";

export type CampaignExecutionAssetBrief = {
  title: string;
  purpose: string;
  intended_message: string;
  touchpoint: string;
  audience: string | null;
  constraints: string[];
};

export const evaluator6CriterionIds = [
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
] as const;

export type Evaluator6CriterionId = (typeof evaluator6CriterionIds)[number];

export type Evaluator6Finding = {
  criterionId: Evaluator6CriterionId;
  status: Evaluator6Status;
  evidenceRefs: string[];
  impact: string;
  explanation: string;
};

export type Evaluator6EvidenceRef = {
  id: string;
  kind: "ASSET" | "UPSTREAM" | "RETRIEVAL";
  filename: string | null;
  score: number | null;
};

export type Evaluator6BlockCode =
  | "MISSING_CAMPAIGN_BRAIN"
  | "INCOMPLETE_CAMPAIGN_BRAIN"
  | "MISSING_FOUNDATION"
  | "STALE_FOUNDATION"
  | "INCOMPLETE_FOUNDATION"
  | "MISSING_ART_DIRECTION"
  | "ART_DIRECTION_NOT_READY"
  | "MISSING_KEY_VISUAL_SELECTION"
  | "STALE_KEY_VISUAL_SELECTION"
  | "INVALID_KEY_VISUAL_RIGHTS"
  | "MISSING_CONFIRMED_MOODBOARD"
  | "MOODBOARD_NOT_CONFIRMED"
  | "STALE_MOODBOARD"
  | "INVALID_ASSET_RIGHTS"
  | "INVALID_ASSET_PROVENANCE"
  | "EVALUATOR_6_RULES_UNAVAILABLE"
  | "ASSET_STALE"
  | "ASSET_INTEGRITY_INVALID"
  | "DEPENDENCY_SNAPSHOT_MISMATCH"
  | "CROSS_CAMPAIGN_ASSET";

export type Evaluator6GateInput = {
  campaignBrain: "READY" | "MISSING" | "INCOMPLETE";
  foundation: "READY" | "MISSING" | "STALE" | "INCOMPLETE";
  artDirection: "READY" | "MISSING" | "STALE" | "NOT_READY";
  keyVisualSelection:
    | "READY"
    | "MISSING"
    | "STALE"
    | "INVALID_RIGHTS";
  moodboard: "READY" | "MISSING" | "STALE" | "NOT_CONFIRMED";
  rules: "READY" | "MISSING";
  assetRightsStatus: Evaluator6RightsStatus;
  provenanceComplete: boolean;
  assetLifecycle: CampaignExecutionAssetLifecycle;
  dependencySnapshotMatches: boolean;
};

export type Evaluator6GateResult =
  | { state: "READY" }
  | {
      state: "BLOCK";
      code: Evaluator6BlockCode;
      message: string;
      stale: boolean;
    };

function block(
  code: Evaluator6BlockCode,
  message: string,
  stale = false,
): Evaluator6GateResult {
  return { state: "BLOCK", code, message, stale };
}

export function assessEvaluator6Gate(
  input: Evaluator6GateInput,
): Evaluator6GateResult {
  if (input.assetLifecycle === "STALE") {
    return block(
      "ASSET_STALE",
      "This Campaign execution Asset version is stale.",
      true,
    );
  }
  if (input.campaignBrain === "MISSING") {
    return block(
      "MISSING_CAMPAIGN_BRAIN",
      "An applicable READY Campaign Brain is required.",
      true,
    );
  }
  if (input.campaignBrain === "INCOMPLETE") {
    return block(
      "INCOMPLETE_CAMPAIGN_BRAIN",
      "The exact five current Campaign Brain inputs are required.",
      true,
    );
  }
  if (input.foundation === "MISSING") {
    return block(
      "MISSING_FOUNDATION",
      "An Approved Strategy is required.",
      true,
    );
  }
  if (input.foundation === "STALE") {
    return block(
      "STALE_FOUNDATION",
      "Your campaign has changed since this Asset was created. Reconfirm the Strategy and Visual Development, then Evaluate with Brain again.",
      true,
    );
  }
  if (input.foundation === "INCOMPLETE") {
    return block(
      "INCOMPLETE_FOUNDATION",
      "The exact six-section Approved Strategy is required.",
      true,
    );
  }
  if (input.artDirection === "MISSING") {
    return block(
      "MISSING_ART_DIRECTION",
      "A current Art Direction is required.",
      true,
    );
  }
  if (input.artDirection === "STALE") {
    return block(
      "ART_DIRECTION_NOT_READY",
      "The Art Direction is stale.",
      true,
    );
  }
  if (input.artDirection === "NOT_READY") {
    return block(
      "ART_DIRECTION_NOT_READY",
      "The exact READY Art Direction is required.",
      true,
    );
  }
  if (input.keyVisualSelection === "MISSING") {
    return block(
      "MISSING_KEY_VISUAL_SELECTION",
      "Current human-selected Key Visual versions are required.",
      true,
    );
  }
  if (input.keyVisualSelection === "STALE") {
    return block(
      "STALE_KEY_VISUAL_SELECTION",
      "The selected Key Visual versions are stale.",
      true,
    );
  }
  if (input.keyVisualSelection === "INVALID_RIGHTS") {
    return block(
      "INVALID_KEY_VISUAL_RIGHTS",
      "Selected Key Visual rights or provenance are not acceptable.",
      true,
    );
  }
  if (input.moodboard === "MISSING") {
    return block(
      "MISSING_CONFIRMED_MOODBOARD",
      "A human-confirmed READY_FOR_PROPOSAL Moodboard is required.",
      true,
    );
  }
  if (input.moodboard === "STALE") {
    return block(
      "STALE_MOODBOARD",
      "The approved Moodboard is stale.",
      true,
    );
  }
  if (input.moodboard === "NOT_CONFIRMED") {
    return block(
      "MOODBOARD_NOT_CONFIRMED",
      "The Moodboard must be evaluated and confirmed by a human.",
      true,
    );
  }
  if (!evaluator6AcceptableRights.includes(
    input.assetRightsStatus as (typeof evaluator6AcceptableRights)[number],
  )) {
    return block(
      "INVALID_ASSET_RIGHTS",
      "Acceptable execution Asset rights are required.",
    );
  }
  if (!input.provenanceComplete) {
    return block(
      "INVALID_ASSET_PROVENANCE",
      "Complete execution Asset provenance is required.",
    );
  }
  if (input.rules === "MISSING") {
    return block(
      "EVALUATOR_6_RULES_UNAVAILABLE",
      "Campaign Brain comparison rules are required.",
    );
  }
  if (!input.dependencySnapshotMatches) {
    return block(
      "DEPENDENCY_SNAPSHOT_MISMATCH",
      "The execution Asset dependency snapshot is no longer current.",
      true,
    );
  }
  return { state: "READY" };
}

export class Evaluator6EvidenceError extends Error {
  readonly code = "EVALUATOR_6_INVALID_EVIDENCE";

  constructor(message: string) {
    super(message);
    this.name = "Evaluator6EvidenceError";
  }
}

export function validateEvaluator6EvidenceRefs(
  findings: Evaluator6Finding[],
  evidence: Evaluator6EvidenceRef[],
): Evaluator6Finding[] {
  if (findings.length === 0) {
    throw new Evaluator6EvidenceError(
      "The Campaign Brain returned no structured findings.",
    );
  }
  const allowed = new Set(evidence.map((reference) => reference.id));
  return findings.map((finding) => {
    const refs = Array.from(
      new Set(finding.evidenceRefs.map((reference) => reference.trim())),
    ).filter(Boolean);
    if (refs.length === 0 || refs.some((reference) => !allowed.has(reference))) {
      throw new Evaluator6EvidenceError(
        "The Campaign Brain returned an evidence reference outside the exact run allowlist.",
      );
    }
    return { ...finding, evidenceRefs: refs };
  });
}

export function deriveEvaluator6Status(
  findings: Evaluator6Finding[],
): Evaluator6Status {
  if (findings.some((finding) => finding.status === "NEEDS_ATTENTION")) {
    return "NEEDS_ATTENTION";
  }
  if (
    findings.some((finding) => finding.status === "INSUFFICIENT_EVIDENCE")
  ) {
    return "INSUFFICIENT_EVIDENCE";
  }
  return "ALIGNED";
}
