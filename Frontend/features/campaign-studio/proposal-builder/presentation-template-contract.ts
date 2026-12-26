export const presentationTemplateStatuses = [
  "DRAFT",
  "ACTIVE",
  "ARCHIVED",
] as const;

export type PresentationTemplateStatus =
  (typeof presentationTemplateStatuses)[number];

export const presentationAspectRatios = ["WIDE_16_9", "STANDARD_4_3"] as const;

export type PresentationAspectRatio =
  (typeof presentationAspectRatios)[number];

export const presentationPlaceholderTypes = [
  "TITLE",
  "SUBTITLE",
  "BODY",
  "BULLETS",
  "IMAGE",
  "LOGO",
  "CHART",
  "FOOTER",
  "PAGE_NUMBER",
] as const;

export type PresentationPlaceholderType =
  (typeof presentationPlaceholderTypes)[number];

export type NormalizedBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type NormalizedInsets = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export type PresentationTextLengthGuidance = {
  preferredMaximumCharacters: number;
  hardMaximumCharacters?: number;
};

export type PresentationAspectRatioGuidance = {
  width: number;
  height: number;
};

export type PresentationPlaceholderDefinition = {
  placeholderId: string;
  type: PresentationPlaceholderType;
  required: boolean;
  maximumItemCount?: number;
  textLengthGuidance?: PresentationTextLengthGuidance;
  aspectRatioGuidance?: PresentationAspectRatioGuidance;
  semanticPurpose: string;
  order: number;
  layer: number;
  bounds: NormalizedBounds;
};

export type PresentationLayoutRenderHints = {
  contentAlignment?: "START" | "CENTER" | "END";
  textDensity?: "LOW" | "MEDIUM" | "HIGH";
  visualEmphasis?: "TEXT" | "BALANCED" | "VISUAL";
  allowFullBleed?: boolean;
};

export type PresentationSlideLayout = {
  layoutId: string;
  layoutKey: string;
  name: string;
  slideKind: string;
  placeholders: PresentationPlaceholderDefinition[];
  renderHints?: PresentationLayoutRenderHints;
};

export type PresentationTemplateLogoSlot = {
  slotId: string;
  kind: "BRAND" | "AGENCY_PARTNER";
  required: boolean;
  placeholderIds: string[];
};

export type PresentationFooterBehavior = {
  mode: "NONE" | "TEMPLATE_DEFAULT" | "PRESENTATION_TITLE";
  showOnFirstSlide: boolean;
};

export type PresentationPageNumberBehavior = {
  enabled: boolean;
  showOnFirstSlide: boolean;
  format: "NUMBER" | "NUMBER_OF_TOTAL";
};

export type PresentationThemeTokens = {
  headingFontFamily: string;
  bodyFontFamily: string;
  primaryTextColor: string;
  secondaryTextColor: string;
  backgroundColor: string;
  accentColors: string[];
  spacingScale: number[];
  defaultMargins: NormalizedInsets;
};

export type PresentationTemplateReference = {
  templateId: string;
  templateKey: string;
  version: number;
};

export type PresentationTemplate = PresentationTemplateReference & {
  name: string;
  description: string;
  status: PresentationTemplateStatus;
  aspectRatio: PresentationAspectRatio;
  theme: PresentationThemeTokens;
  layouts: PresentationSlideLayout[];
  logoSlots: PresentationTemplateLogoSlot[];
  footer: PresentationFooterBehavior;
  pageNumbers: PresentationPageNumberBehavior;
};
