export type BrandAssetFormState = {
  status: "idle" | "success" | "error";
  message: string;
};

export const initialBrandAssetFormState: BrandAssetFormState = {
  status: "idle",
  message: "",
};
