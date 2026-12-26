import type { CreativeAssetType } from "@/features/campaign-studio/proposal-builder/creative-asset-catalog";
import type {
  CampaignExecutionAssetBrief,
  Evaluator6BlockCode,
  Evaluator6Finding,
  Evaluator6RightsStatus,
  Evaluator6Status,
} from "@/features/campaign-studio/proposal-builder/evaluator-6-contract";

export type ExecutionAssetEvaluationView = {
  id: string;
  runId: string;
  contentHash: string;
  status: Evaluator6Status;
  findings: Evaluator6Finding[];
  evidenceCount: number;
  createdAt: string;
};

export type ExecutionAssetRunView = {
  id: string;
  status: "RUNNING" | "COMPLETED" | "FAILED" | "BLOCKED";
  blockCode: string | null;
  message: string | null;
  createdAt: string;
  completedAt: string | null;
};

export type ExecutionAssetVersionState =
  | "CURRENT"
  | "HISTORICAL"
  | "DRAFT_REVISION"
  | "EVALUATION_PENDING"
  | "EVALUATION_FAILED";

export type ExecutionAssetVersionView = {
  id: string;
  logicalAssetId: string;
  version: number;
  origin: "UPLOADED" | "GENERATED" | "EDITED";
  title: string;
  assetType: string;
  touchpoint: string;
  brief: CampaignExecutionAssetBrief;
  rightsStatus: Evaluator6RightsStatus;
  provenanceNote: string;
  width: number | null;
  height: number | null;
  byteSize: number;
  contentHash: string;
  /** Body of a written Asset; null for an image Asset. */
  contentText: string | null;
  previewUrl: string | null;
  evaluationState: Evaluator6Status | "NOT_EVALUATED";
  lifecycleState: "DRAFT" | "FINALIZED_FOR_PROPOSAL" | "STALE";
  versionState: ExecutionAssetVersionState;
  staleReason: string | null;
  createdAt: string;
  evaluations: ExecutionAssetEvaluationView[];
  runs: ExecutionAssetRunView[];
};

export type ExecutionAssetGroupView = {
  logicalAssetId: string;
  current: ExecutionAssetVersionView;
  candidate: ExecutionAssetVersionView | null;
  history: ExecutionAssetVersionView[];
};

export type ExecutionAssetRevisionWorkflowState =
  | { state: "READY" }
  | { state: "READ_ONLY"; message: string };

export type ExecutionAssetsWorkspaceData = {
  campaignId: string;
  campaignName: string;
  brandName: string;
  assetTypes: CreativeAssetType[];
  enabledAssetTypeKeys: string[];
  revisionWorkflow: ExecutionAssetRevisionWorkflowState;
  gate:
    | { state: "READY"; message: string }
    | {
        state: "BLOCK";
        code: Evaluator6BlockCode;
        message: string;
        stale: boolean;
      };
  assets: ExecutionAssetVersionView[];
  assetGroups: ExecutionAssetGroupView[];
};

export type ExecutionAssetActionState = {
  status: "idle" | "success" | "error" | "blocked";
  message: string;
  outcome?: "PROMOTED" | "REVISION_PRESERVED" | "CURRENT_REEVALUATED";
  executionAssetId?: string;
  currentAssetId?: string;
  candidateAssetId?: string;
};

export const initialExecutionAssetActionState: ExecutionAssetActionState = {
  status: "idle",
  message: "",
};
