export type CampaignBrainBuildRequestFormState = {
  status: "idle" | "error";
  message: string;
};

export const initialCampaignBrainBuildRequestFormState: CampaignBrainBuildRequestFormState = {
  status: "idle",
  message: "",
};
