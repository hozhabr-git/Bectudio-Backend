export type CampaignDocumentDownloadFormState = {
  status: "idle" | "error";
  message: string;
};

export const initialCampaignDocumentDownloadFormState: CampaignDocumentDownloadFormState =
  {
    status: "idle",
    message: "",
  };
