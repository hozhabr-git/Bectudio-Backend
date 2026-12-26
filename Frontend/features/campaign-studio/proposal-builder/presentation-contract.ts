import type {
  NormalizedBounds,
  PresentationTemplateReference,
} from "@/features/campaign-studio/proposal-builder/presentation-template-contract";

export const CANONICAL_PRESENTATION_SCHEMA_VERSION =
  "campaign-presentation-v1" as const;

export const presentationLifecycleStates = [
  "DRAFT",
  "STRUCTURED",
  "GENERATED",
  "EVALUATED",
  "READY_TO_PUBLISH",
  "PUBLISHED",
  "STALE",
] as const;

export type PresentationLifecycle =
  (typeof presentationLifecycleStates)[number];

export const presentationPurposes = [
  "CLIENT_PRESENTATION",
  "EXECUTIVE_REVIEW",
  "INTERNAL_CREATIVE_REVIEW",
] as const;

export type PresentationPurpose = (typeof presentationPurposes)[number];

export const presentationDeckDepths = [
  "EXECUTIVE",
  "STANDARD",
  "DETAILED",
] as const;

export type PresentationDeckDepth = (typeof presentationDeckDepths)[number];

export const presentationTextDirections = ["AUTO", "LTR", "RTL"] as const;

export type PresentationTextDirection =
  (typeof presentationTextDirections)[number];

export const presentationVisualIntents = [
  "NO_VISUAL",
  "USE_EXISTING_ASSET",
  "USE_KEY_VISUAL",
  "GENERATE_VISUAL",
  "USE_BRAND_ASSET",
] as const;

export type PresentationVisualIntent =
  (typeof presentationVisualIntents)[number];

export const presentationAssetSourceTypes = [
  "FINALIZED_CAMPAIGN_ASSET",
  "BRAND_ASSET",
  "PRESENTATION_UPLOAD",
  "PRESENTATION_GENERATED_ASSET",
] as const;

export type PresentationAssetSourceType =
  (typeof presentationAssetSourceTypes)[number];

export const presentationAssetFitModes = ["CONTAIN", "COVER", "FILL"] as const;

export type PresentationAssetFitMode =
  (typeof presentationAssetFitModes)[number];

export const presentationEvidenceSourceTypes = [
  "CAMPAIGN_BRAIN",
  "CREATIVE_FOUNDATION",
  "ART_DIRECTION",
  "KEY_VISUAL",
  "MOODBOARD",
  "FINALIZED_EXECUTION_ASSET",
  "PROPOSAL_SECTION",
  "PRESENTATION_SOURCE",
] as const;

export type PresentationEvidenceSourceType =
  (typeof presentationEvidenceSourceTypes)[number];

export type PresentationAssetBinding = {
  assetBindingId: string;
  assetSourceType: PresentationAssetSourceType;
  assetVersionId: string;
  assetHash: string;
};

export type PresentationSetupAssetReference = {
  assetBindingId: string;
  assetVersionId: string;
  assetHash: string;
};

export type PresentationSetup = {
  title: string;
  subtitle?: string;
  purpose: PresentationPurpose;
  audience: string;
  language: string;
  textDirection: PresentationTextDirection;
  deckDepth: PresentationDeckDepth;
  tone: string;
  template: PresentationTemplateReference;
  brandLogo?: PresentationSetupAssetReference;
  agencyPartnerLogo?: PresentationSetupAssetReference;
  selectedSectionKeys: string[];
  userNotes?: string;
};

export type CampaignBrainSnapshotReference = {
  buildId: string;
  buildNumber: number;
  contentHash: string;
};

export type CreativeFoundationSnapshotReference = {
  snapshotId: string;
  version: number;
  contentHash: string;
};

export type ArtDirectionSnapshotReference = {
  artDirectionId: string;
  version: number;
  contentHash: string;
};

export type KeyVisualVersionReference = {
  keyVisualVersionId: string;
  version: number;
  selectionVersion: number;
  manifestHash: string;
};

export type MoodboardSnapshotReference = {
  moodboardId: string;
  version: number;
  manifestHash: string;
};

export type VisualDevelopmentSnapshotReference = {
  artDirection: ArtDirectionSnapshotReference;
  selectedKeyVisuals: KeyVisualVersionReference[];
  moodboard: MoodboardSnapshotReference;
};

export type FinalizedExecutionAssetReference = {
  assetVersionId: string;
  assetHash: string;
  evaluationId?: string;
  evaluationRunId?: string;
  finalizationReferenceId?: string;
};

export type PresentationUpstreamSnapshots = {
  campaignBrain?: CampaignBrainSnapshotReference;
  creativeFoundation?: CreativeFoundationSnapshotReference;
  visualDevelopment?: VisualDevelopmentSnapshotReference;
  finalizedExecutionAssets: FinalizedExecutionAssetReference[];
};

export type PresentationEvidenceReference = {
  evidenceReferenceId: string;
  sourceType: PresentationEvidenceSourceType;
  sourceArtifactVersionId: string;
  claimId?: string;
  slideElementReference?: string;
};

export type PresentationSlideLayoutReference = {
  layoutId: string;
  layoutKey: string;
};

export type NormalizedPoint = {
  x: number;
  y: number;
};

export type PresentationAssetPlacement = {
  assetPlacementId: string;
  placeholderId: string;
  assetBindingId: string;
  assetSourceType: PresentationAssetSourceType;
  assetVersionId: string;
  assetHash: string;
  crop?: NormalizedBounds;
  focalPoint?: NormalizedPoint;
  altText: string;
  fitMode: PresentationAssetFitMode;
};

export const presentationSlideLockStates = [
  "UNLOCKED",
  "PARTIALLY_LOCKED",
  "LOCKED",
] as const;

export type PresentationSlideLockState =
  (typeof presentationSlideLockStates)[number];

export const presentationSlideLockableFields = [
  "TITLE",
  "SUBTITLE",
  "BODY",
  "BULLETS",
  "SPEAKER_NOTES",
  "LAYOUT",
  "ASSETS",
  "EVIDENCE",
] as const;

export type PresentationSlideLockableField =
  (typeof presentationSlideLockableFields)[number];

export type PresentationSlideLock = {
  state: PresentationSlideLockState;
  fields: PresentationSlideLockableField[];
  reason?: string;
};

export type CanonicalPresentationSlide = {
  slideId: string;
  order: number;
  slideKind: string;
  layout: PresentationSlideLayoutReference;
  narrativeRole: string;
  title: string;
  subtitle?: string;
  body?: string;
  bullets?: string[];
  speakerNotes?: string;
  visualIntent: PresentationVisualIntent;
  assetPlacements: PresentationAssetPlacement[];
  evidenceReferenceIds: string[];
  lock: PresentationSlideLock;
  contentHash: string;
};

export type CanonicalPresentation = {
  presentationId: string;
  campaignId: string;
  version: number;
  schemaVersion: typeof CANONICAL_PRESENTATION_SCHEMA_VERSION;
  contentHash: string;
  createdAt: string;
  updatedAt: string;
  lifecycle: PresentationLifecycle;
  setup: PresentationSetup;
  upstreamSnapshots: PresentationUpstreamSnapshots;
  slides: CanonicalPresentationSlide[];
  assetBindings: PresentationAssetBinding[];
  evidenceReferences: PresentationEvidenceReference[];
};

export type CanonicalPresentationVersionIdentity = Pick<
  CanonicalPresentation,
  | "presentationId"
  | "campaignId"
  | "version"
  | "schemaVersion"
  | "contentHash"
>;
