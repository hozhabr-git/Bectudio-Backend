export type CampaignPilotFormState = {
  status: "idle" | "error";
  message: string;
};

export const initialCampaignPilotFormState: CampaignPilotFormState = {
  status: "idle",
  message: "",
};
