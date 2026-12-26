export type CreativeAssetActionState = {
  status: "idle" | "success" | "error" | "blocked";
  message: string;
  outcome?: "PROMOTED" | "REVISION_PRESERVED" | "CURRENT_REEVALUATED";
  /** Populated by the draft action so the editor can show the suggestion. */
  draft?: string;
  executionAssetId?: string;
  currentAssetId?: string;
  candidateAssetId?: string;
};

export const initialCreativeAssetActionState: CreativeAssetActionState = {
  status: "idle",
  message: "",
};
