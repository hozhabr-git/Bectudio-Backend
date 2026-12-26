import type {
  PresentationSlideLayout,
  PresentationTemplate,
} from "@/features/campaign-studio/proposal-builder/presentation-template-contract";

const titleBounds = { x: 0.08, y: 0.1, width: 0.56, height: 0.18 };
const bodyBounds = { x: 0.08, y: 0.3, width: 0.48, height: 0.48 };
const visualBounds = { x: 0.61, y: 0.08, width: 0.31, height: 0.78 };

function layout(
  layoutKey: string,
  name: string,
  slideKind: string,
  options: { body?: boolean; visual?: boolean },
): PresentationSlideLayout {
  const placeholders: PresentationSlideLayout["placeholders"] = [
    {
      placeholderId: `${layoutKey}-title`,
      type: "TITLE",
      required: true,
      textLengthGuidance: {
        preferredMaximumCharacters: 72,
        hardMaximumCharacters: 180,
      },
      semanticPurpose: `${name} heading`,
      order: 1,
      layer: 2,
      bounds: titleBounds,
    },
  ];
  if (options.body) {
    placeholders.push({
      placeholderId: `${layoutKey}-body`,
      type: "BODY",
      required: false,
      textLengthGuidance: {
        preferredMaximumCharacters: 320,
        hardMaximumCharacters: 700,
      },
      semanticPurpose: `${name} narrative`,
      order: 2,
      layer: 2,
      bounds: bodyBounds,
    });
  }
  if (options.visual) {
    placeholders.push({
      placeholderId: `${layoutKey}-image`,
      type: "IMAGE",
      required: false,
      maximumItemCount: 1,
      aspectRatioGuidance: { width: 16, height: 9 },
      semanticPurpose: `${name} Campaign Asset`,
      order: 3,
      layer: 1,
      bounds: visualBounds,
    });
  }
  return {
    layoutId: `bextudio-standard-${layoutKey}`,
    layoutKey,
    name,
    slideKind,
    placeholders,
    renderHints: {
      contentAlignment: "START",
      textDensity: options.body ? "MEDIUM" : "LOW",
      visualEmphasis: options.visual ? "BALANCED" : "TEXT",
      allowFullBleed: false,
    },
  };
}

export const campaignPresentationTemplates: PresentationTemplate[] = [
  {
    templateId: "template-bextudio-standard",
    templateKey: "bextudio-standard",
    version: 1,
    name: "Bextudio Standard",
    description: "Balanced strategy and creative storytelling for client rooms.",
    status: "ACTIVE",
    aspectRatio: "WIDE_16_9",
    theme: {
      headingFontFamily: "Geist",
      bodyFontFamily: "Geist",
      primaryTextColor: "#101820",
      secondaryTextColor: "#53616a",
      backgroundColor: "#ffffff",
      accentColors: ["#0891b2", "#ef8354"],
      spacingScale: [0, 0.25, 0.5, 0.75, 1],
      defaultMargins: { top: 0.07, right: 0.07, bottom: 0.07, left: 0.07 },
    },
    layouts: [
      layout("cover", "Campaign Cover", "COVER", { visual: true }),
      layout("narrative", "Narrative", "CONTENT", { body: true }),
      layout("split", "Text and Visual", "CONTENT", {
        body: true,
        visual: true,
      }),
      layout("visual", "Visual Focus", "VISUAL", { visual: true }),
      layout("closing", "Closing", "CLOSING", { body: true }),
    ],
    logoSlots: [],
    footer: { mode: "PRESENTATION_TITLE", showOnFirstSlide: false },
    pageNumbers: {
      enabled: true,
      showOnFirstSlide: false,
      format: "NUMBER_OF_TOTAL",
    },
  },
];
