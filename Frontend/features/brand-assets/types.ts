export type BrandProductAsset = {
  id: string;
  brand_id: string;
  name: string;
  sku: string | null;
  image_path: string;
  prompt_hint: string | null;
  trigger_terms: string[];
  is_active: boolean;
};

export type BrandCharacterAsset = {
  id: string;
  brand_id: string;
  name: string;
  image_path: string;
  prompt_hint: string | null;
  trigger_terms: string[];
  is_active: boolean;
};

export type BrandPatternAsset = {
  id: string;
  brand_id: string;
  name: string;
  image_path: string;
  prompt_hint: string | null;
  trigger_terms: string[];
  is_active: boolean;
};

export type BrandImageReferenceRole =
  | "logo"
  | "pattern"
  | "character"
  | "product"
  | "reference";

export type BrandImageReference = {
  role: BrandImageReferenceRole;
  name: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  base64: string;
  promptHint: string | null;
};
