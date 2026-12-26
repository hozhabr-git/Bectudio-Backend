import type { ArtDirectionContent } from "@/features/campaign-studio/visual-development/art-direction";
import type { StructuredVisualBrief, VisionManifest } from "@/features/campaign-studio/visual-development/key-visual-concepts";

export type VisualStageKey = "ART_DIRECTION" | "KEY_VISUALS" | "MOODBOARD";
export type VisualStageState = "AVAILABLE" | "IN_PROGRESS" | "AWAITING_APPROVAL" | "READY" | "LOCKED" | "STALE";
export type ReflectionState = "ALIGNED" | "NEEDS_ATTENTION" | "INSUFFICIENT_EVIDENCE" | "NOT_EVALUATED";

export type VisualReflection = {
  id: string;
  status: ReflectionState;
  findings: Array<{
    criterion: string;
    status: Exclude<ReflectionState, "NOT_EVALUATED">;
    evidence: string | null;
    impact: string;
    explanation: string;
    scope?: "ITEM" | "BOARD";
    itemId?: string | null;
  }>;
  createdAt: string;
};

export type ArtDirectionView = {
  id: string;
  version: number;
  content: ArtDirectionContent;
  status: "DRAFT" | "READY_FOR_KEY_VISUALS" | "STALE";
  createdAt: string;
  staleReason: string | null;
  staleAt: string | null;
  reflection: VisualReflection | null;
};

export type KeyVisualCandidateView = {
  id: string;
  version: number;
  title: string;
  visualBrief: StructuredVisualBrief;
  visionManifest: VisionManifest;
  origin: "USER" | "COPILOT";
  route: "TEXT_TO_IMAGE" | "UPLOAD";
  rightsStatus: string;
  evaluationState: ReflectionState;
  selectedForMoodboard: boolean;
  selectionVersion: number;
  status: "ACTIVE" | "STALE";
  staleReason: string | null;
  staleAt: string | null;
  asset: { id: string; width: number | null; height: number | null; signedUrl: string | null };
  reflection: VisualReflection | null;
  createdAt: string;
};

export type MoodboardItemView = {
  id: string;
  position: number;
  sourceKind: string;
  sourceCandidateId: string | null;
  caption: string;
  visualRationale: string;
  asset: { id: string | null; width: number | null; height: number | null; signedUrl: string | null };
  reflections: VisualReflection["findings"];
};

export type MoodboardView = {
  id: string;
  version: number;
  visualRationale: string;
  status: "DRAFT" | "READY_FOR_PROPOSAL" | "STALE";
  evaluationState: ReflectionState;
  rightsStatus: "ACCEPTABLE" | "NEEDS_REVIEW";
  selectedConceptIds: string[];
  staleReason: string | null;
  staleAt: string | null;
  items: MoodboardItemView[];
  reflection: VisualReflection | null;
  createdAt: string;
};

export type VisualDevelopmentWorkspaceData = {
  campaignId: string;
  campaignName: string;
  brandName: string;
  brain: { buildId: string | null; buildNumber: number | null; applicable: boolean };
  foundation: {
    id: string;
    version: number;
    status: "READY" | "STALE";
    staleReason: string | null;
    staleAt: string | null;
  } | null;
  stages: Record<VisualStageKey, VisualStageState>;
  artDirections: ArtDirectionView[];
  readyArtDirectionId: string | null;
  candidates: KeyVisualCandidateView[];
  moodboards: MoodboardView[];
};
