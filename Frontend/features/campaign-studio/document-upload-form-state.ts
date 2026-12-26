export type CampaignDocumentUploadFormState = {
  status: "idle" | "error";
  message: string;
};

export const initialCampaignDocumentUploadFormState: CampaignDocumentUploadFormState = {
  status: "idle",
  message: "",
};
