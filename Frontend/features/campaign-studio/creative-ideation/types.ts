export const creativeFoundationSectionDefinitions = [
  {
    key: "BIG_IDEA",
    label: "Big Idea",
    guidance: "The single memorable thought that organizes the Campaign.",
  },
  {
    key: "CAMPAIGN_THEME",
    label: "Campaign Theme",
    guidance: "The unifying expression that makes the Campaign recognizable.",
  },
  {
    key: "BRAND_NARRATIVE",
    label: "Brand Narrative",
    guidance: "The role and point of view the brand takes in this Campaign.",
  },
  {
    key: "STORYTELLING",
    label: "Storytelling",
    guidance: "The narrative arc, tension, and progression across touchpoints.",
  },
  {
    key: "MESSAGING_HIERARCHY",
    label: "Messaging Hierarchy",
    guidance: "The ordered primary, supporting, and proof messages.",
  },
  {
    key: "CREATIVE_TERRITORIES",
    label: "Creative Territories",
    guidance: "Distinct, strategically credible territories for exploration.",
  },
] as const;

export const creativeBriefSectionDefinitions = creativeFoundationSectionDefinitions;

export type CreativeFoundationSectionKey =
  (typeof creativeFoundationSectionDefinitions)[number]["key"];

export type CreativeBriefSectionKey =
  (typeof creativeBriefSectionDefinitions)[number]["key"];

export type CreativeBriefStatus = "DRAFT" | "APPROVED";
export type CreativeAgentKind = "BRAINSTORMER" | "EVALUATOR";
export type CreativeDirectionOrigin = "USER" | "COPILOT" | "LEGACY";
export type CreativeEvaluationStatus =
  | "ALIGNED"
  | "NEEDS_ATTENTION"
  | "INSUFFICIENT_EVIDENCE";

export type CreativeSource = {
  fileId: string;
  filename: string;
  score: number | null;
};

export type CreativeBriefSection = {
  id: string;
  key: CreativeBriefSectionKey;
  content: string;
  markedDone: boolean;
  sortOrder: number;
};

export type CreativeMessage = {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  sources: CreativeSource[];
  createdAt: string;
};

export type CreativeDirection = {
  id: string;
  sectionKey: CreativeBriefSectionKey;
  title: string | null;
  content: string;
  origin: CreativeDirectionOrigin;
  approvedAt: string | null;
  approvedBy: string | null;
  sourceMessageId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CreativeEvaluation = {
  id: string;
  creativeDirectionId: string | null;
  sectionKey: CreativeBriefSectionKey | null;
  status: CreativeEvaluationStatus;
  explanation: string;
  violatedCriteria: string[];
  evidenceSource: string | null;
  confidence: number | null;
  sources: CreativeSource[];
  resolvedAt: string | null;
  createdAt: string;
};

export type CreativeAsset = {
  id: string;
  originalName: string;
  mimeType: string;
  caption: string | null;
  altText: string | null;
  sortOrder: number;
  signedUrl: string | null;
};

export type CreativeFoundationSectionReadiness = {
  state: "READY_FOR_VISUAL_DEVELOPMENT" | "STALE";
  staleReason: string | null;
  staleAt: string | null;
};

export type CreativeStrategyPendingChange = {
  sectionKey: CreativeFoundationSectionKey;
  contentChanged: boolean;
  baseline: {
    directionId: string;
    title: string | null;
    content: string;
    contentHash: string;
  };
  current: {
    directionId: string;
    title: string | null;
    content: string;
    contentHash: string;
  };
  pinChanges: {
    brainBuild: boolean;
    ruleVersion: boolean;
    ruleContent: boolean;
  };
  snapshotPins: {
    brainBuildId: string;
    ruleVersion: string;
    ruleContentHash: string;
  };
  currentPins: {
    brainBuildId: string;
    brainBuildNumber: number | null;
    ruleVersion: string;
    ruleContentHash: string;
  };
};

export type CreativeFoundationReview = {
  candidate: {
    id: string;
    hash: string;
    status:
      | "PENDING_EVALUATION"
      | "EVALUATED"
      | "PUBLICATION_PENDING"
      | "PUBLISHED"
      | "STALE";
    createdAt: string;
    staleReason: string | null;
  } | null;
  evaluation: {
    id: string;
    verdict:
      | "APPROVED"
      | "NEEDS_ATTENTION"
      | "INSUFFICIENT_EVIDENCE"
      | "REJECTED";
    overallScore: number | null;
    crossSectionFindings: string[];
    criticalFailures: string[];
    recommendedHumanDecision: string;
    evaluatedAt: string;
  } | null;
  publication: {
    id: string;
    status:
      | "AWAITING_CONFIRMATION"
      | "PREPARING_KNOWLEDGE"
      | "READY_TO_ACTIVATE"
      | "ACTIVE"
      | "FAILED_RETRYABLE"
      | "FAILED_TERMINAL"
      | "SUPERSEDED";
    failureCode: string | null;
    failureDetails: string | null;
  } | null;
};

export type CreativeIdeationWorkspace = {
  campaign: { id: string; name: string };
  brand: { id: string; name: string };
  knowledgeSet: {
    id: string;
    brainBuildId: string | null;
    brainBuildNumber: number | null;
    vectorStoreId: string | null;
    readySourceCount: number;
    expectedSourceCount: number;
  };
  brief: {
    id: string;
    status: CreativeBriefStatus;
    languageCode: string;
    approvedAt: string | null;
  };
  sections: CreativeBriefSection[];
  directionsBySection: Partial<
    Record<CreativeBriefSectionKey, CreativeDirection[]>
  >;
  approvedDirectionsBySection: Partial<
    Record<CreativeBriefSectionKey, CreativeDirection>
  >;
  approverNamesById?: Readonly<Record<string, string>>;
  savedDirectionCountsBySection: Partial<
    Record<CreativeBriefSectionKey, number>
  >;
  foundationReadiness: {
    readyDirectionIdsBySection: Partial<
      Record<CreativeFoundationSectionKey, string>
    >;
    sectionReadinessBySection: Partial<
      Record<
        CreativeFoundationSectionKey,
        CreativeFoundationSectionReadiness
      >
    >;
    readySectionCount: number;
    requiredSectionCount: number;
    currentSnapshot: {
      id: string;
      version: number;
      hash?: string;
      brainBuildId: string;
      ruleVersion: string;
      ruleContentHash: string;
    } | null;
    hasHistoricalSnapshot: boolean;
    pendingChanges: CreativeStrategyPendingChange[];
    canPublish: boolean;
    affectedArtifacts: Array<{
      id: string;
      version: number;
      status: string;
    }>;
  };
  foundationReview?: CreativeFoundationReview;
  messagesBySection: Partial<
    Record<CreativeBriefSectionKey, CreativeMessage[]>
  >;
  evaluations: CreativeEvaluation[];
  assets: CreativeAsset[];
  gate: {
    unlocked: boolean;
    testBypassActive: boolean;
    missingDocumentTitles: string[];
  };
};

export type CreativeAutosaveInput = {
  campaignId: string;
  sections: Array<{ sectionKey: CreativeBriefSectionKey; content: string }>;
};

export type CreativeAutosaveResult =
  | { ok: true; sections: Array<{ sectionKey: CreativeBriefSectionKey; content: string }> }
  | { ok: false; message: string };

export function isCreativeBriefSectionKey(
  value: string,
): value is CreativeBriefSectionKey {
  return creativeBriefSectionDefinitions.some((section) => section.key === value);
}

export function isCreativeFoundationSectionKey(
  value: string,
): value is CreativeFoundationSectionKey {
  return creativeFoundationSectionDefinitions.some(
    (section) => section.key === value,
  );
}

export function isExactCreativeFoundationSectionSet(
  sectionKeys: readonly string[],
) {
  const uniqueSectionKeys = new Set(sectionKeys);
  return (
    sectionKeys.length === creativeFoundationSectionDefinitions.length &&
    uniqueSectionKeys.size === creativeFoundationSectionDefinitions.length &&
    creativeFoundationSectionDefinitions.every((section) =>
      uniqueSectionKeys.has(section.key),
    )
  );
}

export function creativeBriefSectionLabel(key: CreativeBriefSectionKey) {
  return creativeBriefSectionDefinitions.find((section) => section.key === key)!.label;
}
