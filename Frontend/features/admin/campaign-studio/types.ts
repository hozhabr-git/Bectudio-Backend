export const campaignPilotLifecycleStatuses = [
  "DRAFT",
  "ACTIVE",
  "ARCHIVED",
] as const;

export type CampaignPilotLifecycleStatus =
  (typeof campaignPilotLifecycleStatuses)[number];

export const campaignPilotDocumentSlots = [
  {
    type: "CLIENT_BRIEF",
    slug: "client-brief",
    title: "Client Brief",
    phase: 1,
    phaseLabel: "Campaign Reference Documents",
    description:
      "The client-approved brief that defines the assignment, audience, objectives, and working constraints.",
    requirementLabel: "PDF reference document · approval not required",
    approvalRequired: false,
  },
  {
    type: "RESEARCH_REPORT",
    slug: "research-report",
    title: "Research Report",
    phase: 1,
    phaseLabel: "Campaign Reference Documents",
    description:
      "Market, audience, category, and competitor research that grounds the Campaign strategy.",
    requirementLabel: "PDF reference document · approval not required",
    approvalRequired: false,
  },
  {
    type: "STRATEGIC_DIAGNOSIS",
    slug: "strategic-diagnosis",
    title: "Strategic Diagnosis Report",
    phase: 1,
    phaseLabel: "Campaign Reference Documents",
    description:
      "The strategic diagnosis that turns the source material into a clear Campaign opportunity.",
    requirementLabel: "PDF reference document · approval not required",
    approvalRequired: false,
  },
  {
    type: "CAMPAIGN_STRATEGY",
    slug: "campaign-strategy",
    title: "Campaign Strategy",
    phase: 2,
    phaseLabel: "Prepare reviewed strategy",
    description:
      "The reviewed strategic direction that defines the Campaign idea, message, and activation logic.",
    requirementLabel: "PDF document · review and approval required",
    approvalRequired: true,
  },
  {
    type: "MEDIA_PLAN",
    slug: "media-plan",
    title: "Media Plan",
    phase: 2,
    phaseLabel: "Prepare reviewed strategy",
    description:
      "The reviewed channel and media plan that turns the Campaign strategy into an executable rollout.",
    requirementLabel: "PDF document · review and approval required",
    approvalRequired: true,
  },
] as const;

export type CampaignPilotDocumentType =
  (typeof campaignPilotDocumentSlots)[number]["type"];

export type CampaignPilotDocumentSlug =
  (typeof campaignPilotDocumentSlots)[number]["slug"];

export type CampaignPilotDocumentPhase = 1 | 2;

export const campaignPilotDocumentReviewStatuses = [
  "NOT_REQUIRED",
  "DRAFT",
  "SUBMITTED_FOR_REVIEW",
  "CHANGES_REQUESTED",
  "APPROVED",
] as const;

export type CampaignPilotDocumentReviewStatus =
  (typeof campaignPilotDocumentReviewStatuses)[number];

export type CampaignPilotDocumentVersionPresentation = {
  id: string;
  fileId: string;
  versionNumber: number;
  reviewStatus: CampaignPilotDocumentReviewStatus;
};

export type CampaignPilotDocumentVersionHistoryItem = {
  id: string;
  fileId: string;
  fileName: string;
  fileSizeBytes: number | null;
  versionNumber: number;
  isCurrent: boolean;
  reviewStatus: CampaignPilotDocumentReviewStatus;
  uploadedBy: {
    id: string;
    label: string;
  };
  uploadedAt: string;
};

export type CampaignPilotDocumentSlotPresentation = {
  id: string;
  type: CampaignPilotDocumentType;
  slug?: CampaignPilotDocumentSlug;
  title: string;
  phase: CampaignPilotDocumentPhase;
  phaseLabel: string;
  description?: string;
  requirementLabel: string;
  approvalRequired: boolean;
  hasCurrentVersion: boolean;
  currentVersion?: CampaignPilotDocumentVersionPresentation | null;
};

export type CampaignPilotBrandOption = {
  id: string;
  name: string;
};

export type CampaignPilot = {
  id: string;
  brandId: string;
  name: string;
  description: string | null;
  lifecycleStatus: CampaignPilotLifecycleStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type CampaignPilotProgress = {
  uploaded: number;
  total: 5;
  phaseOneUploaded: number;
  phaseOneTotal: 3;
  phaseTwoUploaded: number;
  phaseTwoTotal: 2;
};

export type CampaignPilotListItem = {
  id: string;
  name: string;
  description: string | null;
  brand: CampaignPilotBrandOption;
  lifecycleStatus: CampaignPilotLifecycleStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  progress: CampaignPilotProgress;
};

export type CampaignPilotWorkspaceData = {
  campaign: CampaignPilot;
  brand: CampaignPilotBrandOption;
  documents: CampaignPilotDocumentSlotPresentation[];
  progress: CampaignPilotProgress;
  brainBuild?: CampaignPilotBrainBuildPresentation | null;
  latestBrainBuild?: CampaignPilotBrainBuildPresentation | null;
  proposalBuilderReady?: boolean;
};

export const campaignPilotBrainBuildStatuses = [
  "PENDING",
  "BUILDING",
  "READY",
  "FAILED",
  "STALE",
] as const;

export type CampaignPilotBrainBuildStatus =
  (typeof campaignPilotBrainBuildStatuses)[number];

export type CampaignPilotBrainBuildPresentation = {
  id: string;
  buildNumber: number;
  status: CampaignPilotBrainBuildStatus;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CampaignPilotDocumentWorkspaceData = {
  workspace: CampaignPilotWorkspaceData;
  document: CampaignPilotDocumentSlotPresentation;
  signedUrl: string | null;
  inlineUrl: string | null;
  fileName: string | null;
  versionHistory: CampaignPilotDocumentVersionHistoryItem[];
  mediaPlanExecutionTracks?: Array<{
    key: string;
    label: string;
    selected: boolean;
    locked: boolean;
  }>;
};

export type CreateCampaignPilotInput = {
  brandId: string;
  name: string;
  description: string | null;
  actorProfileId: string;
};

export type CreatedCampaignPilot = {
  id: string;
  brand: CampaignPilotBrandOption;
  name: string;
  description: string | null;
};

export const campaignWorkspaceTabs = [
  { key: "overview", label: "Overview" },
  { key: "strategy-documents", label: "Strategy Documents" },
  { key: "campaign-brain", label: "Campaign Brain" },
  {
    key: "creative-ideation-copilot",
    label: "Creative Strategy",
  },
  {
    key: "creative-alignment-reviewer",
    label: "Creative Alignment Reviewer",
  },
] as const;

export type CampaignWorkspaceTab =
  (typeof campaignWorkspaceTabs)[number]["key"];

export function isCampaignWorkspaceTab(
  value: string | undefined,
): value is CampaignWorkspaceTab {
  return campaignWorkspaceTabs.some((tab) => tab.key === value);
}

export function campaignPilotLifecycleLabel(
  status: CampaignPilotLifecycleStatus,
) {
  const labels: Record<CampaignPilotLifecycleStatus, string> = {
    DRAFT: "Draft",
    ACTIVE: "Active",
    ARCHIVED: "Archived",
  };
  return labels[status];
}

export function getCampaignPilotDocumentSlotBySlug(slug: string) {
  return campaignPilotDocumentSlots.find((slot) => slot.slug === slug) ?? null;
}
