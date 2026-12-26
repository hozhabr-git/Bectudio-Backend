import {
  CANONICAL_PRESENTATION_SCHEMA_VERSION,
  type CanonicalPresentation,
  type CanonicalPresentationSlide,
} from "@/features/campaign-studio/proposal-builder/presentation-contract";
import type {
  PresentationSlideLayout,
  PresentationTemplate,
} from "@/features/campaign-studio/proposal-builder/presentation-template-contract";
import type {
  PresentationPreviewAsset,
  PresentationPreviewChecklistItem,
  PresentationPreviewReviewIssue,
} from "@/features/campaign-studio/proposal-builder/presentation-preview-types";

type TemplateSeed = {
  id: string;
  key: string;
  name: string;
  description: string;
  aspectRatio: PresentationTemplate["aspectRatio"];
  headingFont: string;
  bodyFont: string;
  primary: string;
  secondary: string;
  background: string;
  accents: string[];
  margin: number;
  spacing: number[];
  footer: PresentationTemplate["footer"];
};

const placeholderBounds = {
  title: { x: 0.08, y: 0.1, width: 0.56, height: 0.18 },
  subtitle: { x: 0.08, y: 0.31, width: 0.48, height: 0.12 },
  body: { x: 0.08, y: 0.3, width: 0.48, height: 0.48 },
  visual: { x: 0.61, y: 0.08, width: 0.31, height: 0.78 },
} as const;

function layout(
  templateKey: string,
  layoutKey: string,
  name: string,
  slideKind: string,
  mode: "cover" | "narrative" | "split" | "visual" | "closing",
): PresentationSlideLayout {
  const titleBounds =
    mode === "visual"
      ? { x: 0.07, y: 0.08, width: 0.4, height: 0.14 }
      : placeholderBounds.title;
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

  if (mode === "cover") {
    placeholders.push(
      {
        placeholderId: `${layoutKey}-subtitle`,
        type: "SUBTITLE",
        required: false,
        textLengthGuidance: { preferredMaximumCharacters: 120 },
        semanticPurpose: "Opening context",
        order: 2,
        layer: 2,
        bounds: placeholderBounds.subtitle,
      },
      {
        placeholderId: `${layoutKey}-image`,
        type: "IMAGE",
        required: false,
        maximumItemCount: 1,
        aspectRatioGuidance: { width: 4, height: 5 },
        semanticPurpose: "Opening campaign visual",
        order: 3,
        layer: 1,
        bounds: placeholderBounds.visual,
      },
    );
  }

  if (mode === "narrative" || mode === "closing") {
    placeholders.push({
      placeholderId: `${layoutKey}-body`,
      type: "BODY",
      required: false,
      textLengthGuidance: {
        preferredMaximumCharacters: 320,
        hardMaximumCharacters: 700,
      },
      semanticPurpose: `${name} supporting narrative`,
      order: 2,
      layer: 2,
      bounds: placeholderBounds.body,
    });
  }

  if (mode === "split") {
    placeholders.push(
      {
        placeholderId: `${layoutKey}-body`,
        type: "BODY",
        required: false,
        textLengthGuidance: {
          preferredMaximumCharacters: 280,
          hardMaximumCharacters: 600,
        },
        semanticPurpose: "Split narrative",
        order: 2,
        layer: 2,
        bounds: placeholderBounds.body,
      },
      {
        placeholderId: `${layoutKey}-image`,
        type: "IMAGE",
        required: false,
        maximumItemCount: 1,
        aspectRatioGuidance: { width: 4, height: 3 },
        semanticPurpose: "Supporting campaign asset",
        order: 3,
        layer: 1,
        bounds: placeholderBounds.visual,
      },
    );
  }

  if (mode === "visual") {
    placeholders.push(
      {
        placeholderId: `${layoutKey}-image`,
        type: "IMAGE",
        required: false,
        maximumItemCount: 1,
        aspectRatioGuidance: { width: 16, height: 9 },
        semanticPurpose: "Primary visual evidence",
        order: 2,
        layer: 1,
        bounds: { x: 0.07, y: 0.26, width: 0.86, height: 0.58 },
      },
      {
        placeholderId: `${layoutKey}-body`,
        type: "BODY",
        required: false,
        textLengthGuidance: { preferredMaximumCharacters: 180 },
        semanticPurpose: "Visual caption",
        order: 3,
        layer: 2,
        bounds: { x: 0.51, y: 0.08, width: 0.42, height: 0.12 },
      },
    );
  }

  return {
    layoutId: `${templateKey}-${layoutKey}`,
    layoutKey,
    name,
    slideKind,
    placeholders,
    renderHints: {
      contentAlignment: mode === "closing" ? "CENTER" : "START",
      textDensity: mode === "visual" || mode === "cover" ? "LOW" : "MEDIUM",
      visualEmphasis: mode === "visual" ? "VISUAL" : mode === "split" ? "BALANCED" : "TEXT",
      allowFullBleed: mode === "visual",
    },
  };
}

function makeTemplate(seed: TemplateSeed): PresentationTemplate {
  return {
    templateId: seed.id,
    templateKey: seed.key,
    version: 1,
    name: seed.name,
    description: seed.description,
    status: "ACTIVE",
    aspectRatio: seed.aspectRatio,
    theme: {
      headingFontFamily: seed.headingFont,
      bodyFontFamily: seed.bodyFont,
      primaryTextColor: seed.primary,
      secondaryTextColor: seed.secondary,
      backgroundColor: seed.background,
      accentColors: seed.accents,
      spacingScale: seed.spacing,
      defaultMargins: {
        top: seed.margin,
        right: seed.margin,
        bottom: seed.margin,
        left: seed.margin,
      },
    },
    layouts: [
      layout(seed.key, "cover", "Campaign Cover", "COVER", "cover"),
      layout(seed.key, "narrative", "Narrative", "CONTENT", "narrative"),
      layout(seed.key, "split", "Text and Visual", "CONTENT", "split"),
      layout(seed.key, "visual", "Visual Focus", "VISUAL", "visual"),
      layout(seed.key, "closing", "Closing", "CLOSING", "closing"),
    ],
    logoSlots: [],
    footer: seed.footer,
    pageNumbers: {
      enabled: true,
      showOnFirstSlide: false,
      format: "NUMBER_OF_TOTAL",
    },
  };
}

export const presentationPreviewTemplates: PresentationTemplate[] = [
  makeTemplate({
    id: "template-bextudio-standard",
    key: "bextudio-standard",
    name: "Bextudio Standard",
    description: "Balanced strategy and creative storytelling for client rooms.",
    aspectRatio: "WIDE_16_9",
    headingFont: "Geist",
    bodyFont: "Geist",
    primary: "#101820",
    secondary: "#53616a",
    background: "#ffffff",
    accents: ["#0891b2", "#ef8354"],
    margin: 0.07,
    spacing: [0, 0.25, 0.5, 0.75, 1],
    footer: { mode: "PRESENTATION_TITLE", showOnFirstSlide: false },
  }),
  makeTemplate({
    id: "template-executive-minimal",
    key: "executive-minimal",
    name: "Executive Minimal",
    description: "A compact 4:3 format with restrained hierarchy for decision reviews.",
    aspectRatio: "STANDARD_4_3",
    headingFont: "Arial",
    bodyFont: "Arial",
    primary: "#18202a",
    secondary: "#64717d",
    background: "#f7f8f8",
    accents: ["#1f6f78", "#c9a227"],
    margin: 0.09,
    spacing: [0, 0.2, 0.45, 0.7, 0.9],
    footer: { mode: "TEMPLATE_DEFAULT", showOnFirstSlide: false },
  }),
  makeTemplate({
    id: "template-creative-showcase",
    key: "creative-showcase",
    name: "Creative Showcase",
    description: "Visual-first 16:9 composition with expressive coral and green accents.",
    aspectRatio: "WIDE_16_9",
    headingFont: "Trebuchet MS",
    bodyFont: "Arial",
    primary: "#15211d",
    secondary: "#51605a",
    background: "#f4f7f2",
    accents: ["#e6533c", "#2f7d5d"],
    margin: 0.055,
    spacing: [0, 0.3, 0.6, 0.9, 1.2],
    footer: { mode: "NONE", showOnFirstSlide: false },
  }),
];

export const presentationPreviewAssets: PresentationPreviewAsset[] = [
  {
    id: "asset-key-visual",
    library: "FINALIZED_CAMPAIGN_ASSETS",
    title: "Hero Key Visual",
    assetType: "Key visual",
    touchpoint: "Campaign master",
    origin: "Visual Development",
    evaluationState: "Aligned",
    finalizedState: "Human finalized",
    version: 3,
    aspectRatio: "16:9",
    swatch: "coral",
    altText: "Abstract campaign key visual with a bright focal frame",
    assetBindingId: "binding-key-visual",
    assetSourceType: "FINALIZED_CAMPAIGN_ASSET",
    assetVersionId: "fixture-key-visual-v3",
    assetHash: "fixture-key-visual-hash-v3",
  },
  {
    id: "asset-social-execution",
    library: "FINALIZED_CAMPAIGN_ASSETS",
    title: "Social Launch System",
    assetType: "Social execution",
    touchpoint: "Instagram and LinkedIn",
    origin: "Execution Asset workflow",
    evaluationState: "Aligned",
    finalizedState: "Human finalized",
    version: 2,
    aspectRatio: "4:5",
    swatch: "teal",
    altText: "Modular social launch visual shown in portrait format",
    assetBindingId: "binding-social",
    assetSourceType: "FINALIZED_CAMPAIGN_ASSET",
    assetVersionId: "fixture-social-v2",
    assetHash: "fixture-social-hash-v2",
  },
  {
    id: "asset-ooh-execution",
    library: "FINALIZED_CAMPAIGN_ASSETS",
    title: "City Light Execution",
    assetType: "OOH execution",
    touchpoint: "Urban media",
    origin: "Execution Asset workflow",
    evaluationState: "Opportunity to develop",
    finalizedState: "Human finalized",
    version: 1,
    aspectRatio: "2:3",
    swatch: "indigo",
    altText: "Vertical city light campaign execution",
    assetBindingId: "binding-ooh",
    assetSourceType: "FINALIZED_CAMPAIGN_ASSET",
    assetVersionId: "fixture-ooh-v1",
    assetHash: "fixture-ooh-hash-v1",
  },
  {
    id: "asset-brand-logo",
    library: "BRAND_ASSETS",
    title: "Northstar Primary Logo",
    assetType: "Brand logo",
    touchpoint: "All brand materials",
    origin: "Brand Library",
    evaluationState: "Not applicable",
    finalizedState: "Approved brand asset",
    version: 4,
    aspectRatio: "3:1",
    swatch: "ink",
    altText: "Northstar fictional brand wordmark",
    assetBindingId: "binding-brand-logo",
    assetSourceType: "BRAND_ASSET",
    assetVersionId: "fixture-brand-logo-v4",
    assetHash: "fixture-brand-logo-hash-v4",
  },
  {
    id: "asset-brand-mark",
    library: "BRAND_ASSETS",
    title: "Northstar Brand Mark",
    assetType: "Brand mark",
    touchpoint: "Compact placements",
    origin: "Brand Library",
    evaluationState: "Not applicable",
    finalizedState: "Approved brand asset",
    version: 2,
    aspectRatio: "1:1",
    swatch: "lime",
    altText: "Geometric Northstar fictional brand mark",
    assetBindingId: "binding-brand-mark",
    assetSourceType: "BRAND_ASSET",
    assetVersionId: "fixture-brand-mark-v2",
    assetHash: "fixture-brand-mark-hash-v2",
  },
  {
    id: "asset-partner-logo",
    library: "PRESENTATION_UPLOADS",
    title: "Partner Logo",
    assetType: "Agency logo",
    touchpoint: "Presentation only",
    origin: "Local presentation upload",
    evaluationState: "Not evaluated",
    finalizedState: "Presentation material",
    version: 1,
    aspectRatio: "4:1",
    swatch: "graphite",
    altText: "Fictional partner wordmark for presentation use",
    assetBindingId: "binding-partner-logo",
    assetSourceType: "PRESENTATION_UPLOAD",
    assetVersionId: "fixture-partner-logo-v1",
    assetHash: "fixture-partner-logo-hash-v1",
  },
  {
    id: "asset-market-chart",
    library: "PRESENTATION_UPLOADS",
    title: "Market Momentum Chart",
    assetType: "Chart",
    touchpoint: "Strategic opportunity",
    origin: "Presentation upload",
    evaluationState: "Not evaluated",
    finalizedState: "Presentation material",
    version: 1,
    aspectRatio: "16:9",
    swatch: "gold",
    altText: "Fictional market momentum chart with three rising columns",
    assetBindingId: "binding-chart",
    assetSourceType: "PRESENTATION_UPLOAD",
    assetVersionId: "fixture-chart-v1",
    assetHash: "fixture-chart-hash-v1",
  },
  {
    id: "asset-texture",
    library: "PRESENTATION_UPLOADS",
    title: "Supporting Texture",
    assetType: "Supporting image",
    touchpoint: "Section divider",
    origin: "Presentation upload",
    evaluationState: "Not evaluated",
    finalizedState: "Presentation material",
    version: 1,
    aspectRatio: "1:1",
    swatch: "paper",
    altText: "Neutral paper texture for a presentation divider",
    assetBindingId: "binding-texture",
    assetSourceType: "PRESENTATION_UPLOAD",
    assetVersionId: "fixture-texture-v1",
    assetHash: "fixture-texture-hash-v1",
  },
];

const standardTemplate = presentationPreviewTemplates[0];

function slide(
  order: number,
  layoutKey: string,
  slideKind: string,
  narrativeRole: string,
  title: string,
  options: Partial<CanonicalPresentationSlide> = {},
): CanonicalPresentationSlide {
  const selectedLayout = standardTemplate.layouts.find(
    (candidate) => candidate.layoutKey === layoutKey,
  );
  if (!selectedLayout) throw new Error(`Missing fixture layout: ${layoutKey}`);
  return {
    slideId: `fixture-slide-${order}`,
    order,
    slideKind,
    layout: {
      layoutId: selectedLayout.layoutId,
      layoutKey: selectedLayout.layoutKey,
    },
    narrativeRole,
    title,
    visualIntent: "NO_VISUAL",
    assetPlacements: [],
    evidenceReferenceIds: [],
    lock: { state: "UNLOCKED", fields: [] },
    contentHash: `fixture-slide-hash-${order}`,
    ...options,
  };
}

function placement(
  id: string,
  asset: PresentationPreviewAsset,
  placeholderId = "visual-image",
): CanonicalPresentationSlide["assetPlacements"][number] {
  return {
    assetPlacementId: id,
    placeholderId,
    assetBindingId: asset.assetBindingId,
    assetSourceType: asset.assetSourceType,
    assetVersionId: asset.assetVersionId,
    assetHash: asset.assetHash,
    altText: asset.altText,
    fitMode: "COVER",
  };
}

const keyVisualAsset = presentationPreviewAssets[0];
const socialAsset = presentationPreviewAssets[1];
const brandLogoAsset = presentationPreviewAssets[3];

export const canonicalPresentationPreviewFixture: CanonicalPresentation = {
  presentationId: "fixture-presentation-northstar",
  campaignId: "fixture-campaign-northstar",
  version: 1,
  schemaVersion: CANONICAL_PRESENTATION_SCHEMA_VERSION,
  contentHash: "fixture-presentation-content-hash-v1",
  createdAt: "2026-08-13T08:00:00.000Z",
  updatedAt: "2026-08-13T08:00:00.000Z",
  lifecycle: "GENERATED",
  setup: {
    title: "The Useful City / شهرِ به‌دردبخور",
    subtitle: "Northstar mobility launch campaign",
    purpose: "CLIENT_PRESENTATION",
    audience: "Client leadership, brand and growth teams",
    language: "fa-IR, en-US",
    textDirection: "AUTO",
    deckDepth: "STANDARD",
    tone: "Clear, optimistic and evidence-led",
    template: {
      templateId: standardTemplate.templateId,
      templateKey: standardTemplate.templateKey,
      version: standardTemplate.version,
    },
    brandLogo: {
      assetBindingId: brandLogoAsset.assetBindingId,
      assetVersionId: brandLogoAsset.assetVersionId,
      assetHash: brandLogoAsset.assetHash,
    },
    selectedSectionKeys: [
      "challenge",
      "opportunity",
      "objective",
      "big-idea",
      "narrative",
      "messaging",
      "creative-territories",
      "art-direction",
      "key-visual",
      "executions",
    ],
    userNotes: "Keep the strategic logic concise and let finalized visuals carry the story.",
  },
  upstreamSnapshots: {
    campaignBrain: {
      buildId: "fixture-brain-build-8",
      buildNumber: 8,
      contentHash: "fixture-brain-content-hash-8",
    },
    creativeFoundation: {
      snapshotId: "fixture-foundation-snapshot-6",
      version: 6,
      contentHash: "fixture-foundation-content-hash-6",
    },
    visualDevelopment: {
      artDirection: {
        artDirectionId: "fixture-art-direction-4",
        version: 4,
        contentHash: "fixture-art-direction-content-hash-4",
      },
      selectedKeyVisuals: [
        {
          keyVisualVersionId: keyVisualAsset.assetVersionId,
          version: keyVisualAsset.version,
          selectionVersion: 2,
          manifestHash: "fixture-key-visual-manifest-hash-v3",
        },
      ],
      moodboard: {
        moodboardId: "fixture-moodboard-5",
        version: 5,
        manifestHash: "fixture-moodboard-manifest-hash-5",
      },
    },
    finalizedExecutionAssets: presentationPreviewAssets
      .filter((asset) => asset.library === "FINALIZED_CAMPAIGN_ASSETS")
      .map((asset) => ({
        assetVersionId: asset.assetVersionId,
        assetHash: asset.assetHash,
        evaluationId: `fixture-evaluation-${asset.id}`,
        evaluationRunId: `fixture-evaluation-run-${asset.id}`,
        finalizationReferenceId: `fixture-finalization-${asset.id}`,
      })),
  },
  slides: [
    slide(1, "cover", "COVER", "Opening", "The Useful City / شهرِ به‌دردبخور", {
      subtitle: "A campaign platform for everyday movement",
      body: "Northstar mobility launch campaign",
      evidenceReferenceIds: ["evidence-brain"],
    }),
    slide(2, "narrative", "CONTENT", "Campaign challenge", "حرکت زیاد است؛ پیشرفت کم حس می‌شود", {
      body: "Urban audiences have more mobility options, yet daily decisions still feel fragmented and effortful.",
      evidenceReferenceIds: ["evidence-brain", "evidence-foundation"],
    }),
    slide(3, "split", "CONTENT", "Strategic opportunity", "Make progress feel visible", {
      body: "Northstar can turn routine movement into a clear signal of personal and collective progress.",
      bullets: ["Show useful outcomes", "Reward consistency", "Connect individual action to the city"],
      visualIntent: "USE_EXISTING_ASSET",
      evidenceReferenceIds: ["evidence-brain"],
    }),
    slide(4, "narrative", "CONTENT", "Campaign objective", "از جابه‌جایی تا پیشرفت", {
      body: "Build preference by making Northstar the easiest way to recognize that every useful trip moves the city forward.",
      evidenceReferenceIds: ["evidence-foundation"],
    }),
    slide(5, "visual", "VISUAL", "Big Idea", "Every move makes the city useful", {
      body: "هر حرکت، یک اثر قابل دیدن.",
      visualIntent: "USE_KEY_VISUAL",
      evidenceReferenceIds: ["evidence-art-direction", "evidence-key-visual"],
    }),
    slide(6, "split", "CONTENT", "Campaign narrative", "A city that answers back", {
      body: "We follow small choices through the city and reveal the practical change they unlock for people around them.",
      visualIntent: "USE_EXISTING_ASSET",
      evidenceReferenceIds: ["evidence-foundation", "evidence-art-direction"],
    }),
    slide(7, "narrative", "CONTENT", "Messaging hierarchy", "One promise, three proof layers", {
      bullets: ["Promise: Your move matters", "Proof: Progress you can see", "Action: Choose the useful route"],
      body: "Copy moves from emotional permission to concrete proof and a simple next action.",
      evidenceReferenceIds: ["evidence-foundation"],
    }),
    slide(8, "split", "CONTENT", "Creative territories", "Utility can feel optimistic", {
      body: "Three territories balance human warmth, urban evidence and a modular visual system.",
      bullets: ["Visible progress", "Shared momentum", "Everyday intelligence"],
      visualIntent: "USE_BRAND_ASSET",
      evidenceReferenceIds: ["evidence-art-direction"],
    }),
    slide(9, "visual", "VISUAL", "Art Direction", "Signals of progress", {
      body: "Crisp geometry, live city texture and one bright focal frame.",
      visualIntent: "USE_KEY_VISUAL",
      evidenceReferenceIds: ["evidence-art-direction"],
    }),
    slide(10, "visual", "VISUAL", "Key Visual", "The city moves with you", {
      body: "Master composition selected by the creative team.",
      visualIntent: "USE_KEY_VISUAL",
      assetPlacements: [placement("fixture-placement-key-visual", keyVisualAsset)],
      evidenceReferenceIds: ["evidence-key-visual"],
      lock: {
        state: "PARTIALLY_LOCKED",
        fields: ["ASSETS"],
        reason: "Human-selected Key Visual version",
      },
    }),
    slide(11, "visual", "VISUAL", "Selected executions", "A system built to travel", {
      body: "Social and city formats keep the same visual logic without repeating the same composition.",
      visualIntent: "USE_EXISTING_ASSET",
      assetPlacements: [placement("fixture-placement-social", socialAsset)],
      evidenceReferenceIds: ["evidence-social"],
    }),
    slide(12, "closing", "CLOSING", "Closing", "حرکت بعدی را مفید انتخاب کنیم", {
      body: "Northstar / Campaign Proposal / Development Preview",
      evidenceReferenceIds: ["evidence-brain"],
      lock: { state: "LOCKED", fields: ["TITLE", "BODY", "LAYOUT"] },
    }),
  ],
  assetBindings: presentationPreviewAssets.map((asset) => ({
    assetBindingId: asset.assetBindingId,
    assetSourceType: asset.assetSourceType,
    assetVersionId: asset.assetVersionId,
    assetHash: asset.assetHash,
  })),
  evidenceReferences: [
    {
      evidenceReferenceId: "evidence-brain",
      sourceType: "CAMPAIGN_BRAIN",
      sourceArtifactVersionId: "fixture-brain-build-8",
      claimId: "fixture-campaign-diagnosis",
    },
    {
      evidenceReferenceId: "evidence-foundation",
      sourceType: "CREATIVE_FOUNDATION",
      sourceArtifactVersionId: "fixture-foundation-snapshot-6",
    },
    {
      evidenceReferenceId: "evidence-art-direction",
      sourceType: "ART_DIRECTION",
      sourceArtifactVersionId: "fixture-art-direction-4",
    },
    {
      evidenceReferenceId: "evidence-key-visual",
      sourceType: "KEY_VISUAL",
      sourceArtifactVersionId: keyVisualAsset.assetVersionId,
    },
    {
      evidenceReferenceId: "evidence-social",
      sourceType: "FINALIZED_EXECUTION_ASSET",
      sourceArtifactVersionId: socialAsset.assetVersionId,
    },
  ],
};

export const presentationPreviewReviewIssues: PresentationPreviewReviewIssue[] = [
  {
    id: "review-structure-clear",
    slideId: "fixture-slide-1",
    status: "NO_ISSUES",
    title: "Opening establishes the campaign clearly",
    detail: "The bilingual title and supporting line create a direct client opening.",
  },
  {
    id: "review-proof-opportunity",
    slideId: "fixture-slide-3",
    status: "OPPORTUNITY",
    title: "Add one concrete market proof point",
    detail: "The opportunity is clear; one verified number could make the decision case more tangible.",
  },
  {
    id: "review-territory-evidence",
    slideId: "fixture-slide-8",
    status: "LIMITED_EVIDENCE",
    title: "Creative territory evidence is limited",
    detail: "Consider connecting each territory to a confirmed audience or channel insight.",
  },
  {
    id: "review-execution-context",
    slideId: "fixture-slide-11",
    status: "OPPORTUNITY",
    title: "Show the execution system across one more touchpoint",
    detail: "A second finalized format would make the campaign system easier to assess.",
  },
];

export const presentationPreviewChecklist: PresentationPreviewChecklistItem[] = [
  { id: "check-story", label: "The story supports the client decision", checked: true },
  { id: "check-evidence", label: "Claims are connected to available evidence", checked: false },
  { id: "check-assets", label: "Only intended assets are included", checked: true },
  { id: "check-language", label: "Persian and English copy has been reviewed", checked: false },
];

export const initialPresentationPreviewAssetIds = [
  "asset-key-visual",
  "asset-social-execution",
  "asset-brand-logo",
  "asset-market-chart",
];

export function clonePresentationPreviewFixture() {
  return structuredClone(canonicalPresentationPreviewFixture);
}

export function clonePresentationPreviewChecklist() {
  return structuredClone(presentationPreviewChecklist);
}
