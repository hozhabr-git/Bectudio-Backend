import type {
  PresentationAssetSourceType,
  PresentationSlideLockState,
} from "@/features/campaign-studio/proposal-builder/presentation-contract";

export const proposalBuilderStages = [
  { key: "SETUP", number: "01", label: "Execution Tracks" },
  { key: "ASSETS", number: "02", label: "Proposal Architecture" },
  { key: "STRUCTURE", number: "03", label: "Slide Visual Build" },
  { key: "BUILD", number: "04", label: "Slide Composition" },
  { key: "REVIEW", number: "05", label: "Review" },
  { key: "PUBLISH", number: "06", label: "Publish" },
] as const;

export type ProposalBuilderStage = (typeof proposalBuilderStages)[number]["key"];

export const previewAssetLibraries = [
  "FINALIZED_CAMPAIGN_ASSETS",
  "BRAND_ASSETS",
  "PRESENTATION_UPLOADS",
] as const;

export type PreviewAssetLibrary = (typeof previewAssetLibraries)[number];

export type PresentationPreviewAsset = {
  id: string;
  library: PreviewAssetLibrary;
  title: string;
  assetType: string;
  touchpoint: string;
  origin: string;
  evaluationState: string;
  finalizedState: string;
  version: number;
  aspectRatio: string;
  swatch: string;
  altText: string;
  assetBindingId: string;
  assetSourceType: PresentationAssetSourceType;
  assetVersionId: string;
  assetHash: string;
  /** Delivery-only preview data. It never enters the canonical Presentation. */
  previewUrl?: string | null;
  /** Written Assets can be inserted into a slide body without pretending to be visuals. */
  contentText?: string | null;
  evidenceReferenceId?: string;
  evaluationId?: string;
  evaluationRunId?: string;
};

export const previewReviewStatuses = [
  "NO_ISSUES",
  "OPPORTUNITY",
  "LIMITED_EVIDENCE",
] as const;

export type PreviewReviewStatus = (typeof previewReviewStatuses)[number];

export type PresentationPreviewReviewIssue = {
  id: string;
  slideId: string;
  status: PreviewReviewStatus;
  title: string;
  detail: string;
};

export type PresentationPreviewChecklistItem = {
  id: string;
  label: string;
  checked: boolean;
};

export type LocalLogoPreview = {
  name: string;
  objectUrl: string;
};

export type LocalLogoPreviews = {
  brand?: LocalLogoPreview;
  agency?: LocalLogoPreview;
};

export type SlideLockChange = {
  slideId: string;
  state: PresentationSlideLockState;
};
