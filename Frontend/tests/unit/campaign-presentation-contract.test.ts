import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  CANONICAL_PRESENTATION_SCHEMA_VERSION,
  type CanonicalPresentation,
} from "@/features/campaign-studio/proposal-builder/presentation-contract";
import {
  hashCanonicalPresentation,
  hashCanonicalPresentationSlide,
} from "@/features/campaign-studio/proposal-builder/presentation-hash";
import type {
  HtmlPresentationRenderer,
  PresentationRendererInput,
  PptxPresentationRenderer,
} from "@/features/campaign-studio/proposal-builder/presentation-renderer-contract";
import type { PresentationTemplate } from "@/features/campaign-studio/proposal-builder/presentation-template-contract";
import { validateCanonicalPresentation } from "@/features/campaign-studio/proposal-builder/presentation-validation";

const contractFiles = [
  "presentation-contract.ts",
  "presentation-template-contract.ts",
  "presentation-renderer-contract.ts",
  "presentation-validation.ts",
  "presentation-hash.ts",
] as const;

function makeTemplate(): PresentationTemplate {
  return {
    templateId: "template-client-standard",
    templateKey: "client-standard",
    version: 3,
    name: "Client Standard",
    description: "A renderer-independent campaign presentation template.",
    status: "ACTIVE",
    aspectRatio: "WIDE_16_9",
    theme: {
      headingFontFamily: "Inter",
      bodyFontFamily: "Inter",
      primaryTextColor: "#111111",
      secondaryTextColor: "#555555",
      backgroundColor: "#ffffff",
      accentColors: ["#009ec1", "#f5b700"],
      spacingScale: [0, 0.25, 0.5, 1],
      defaultMargins: { top: 0.08, right: 0.08, bottom: 0.08, left: 0.08 },
    },
    layouts: [
      {
        layoutId: "layout-opening",
        layoutKey: "opening",
        name: "Opening",
        slideKind: "OPENING",
        placeholders: [
          {
            placeholderId: "opening-title",
            type: "TITLE",
            required: true,
            textLengthGuidance: {
              preferredMaximumCharacters: 80,
              hardMaximumCharacters: 120,
            },
            semanticPurpose: "Opening statement",
            order: 1,
            layer: 1,
            bounds: { x: 0.08, y: 0.1, width: 0.54, height: 0.2 },
          },
          {
            placeholderId: "opening-visual",
            type: "IMAGE",
            required: false,
            maximumItemCount: 1,
            aspectRatioGuidance: { width: 16, height: 9 },
            semanticPurpose: "Campaign key visual",
            order: 2,
            layer: 0,
            bounds: { x: 0.58, y: 0.08, width: 0.34, height: 0.84 },
          },
        ],
        renderHints: {
          contentAlignment: "START",
          textDensity: "LOW",
          visualEmphasis: "BALANCED",
        },
      },
    ],
    logoSlots: [],
    footer: { mode: "NONE", showOnFirstSlide: false },
    pageNumbers: {
      enabled: true,
      showOnFirstSlide: false,
      format: "NUMBER_OF_TOTAL",
    },
  };
}

function makePresentation(): CanonicalPresentation {
  return {
    presentationId: "presentation-1",
    campaignId: "campaign-1",
    version: 2,
    schemaVersion: CANONICAL_PRESENTATION_SCHEMA_VERSION,
    contentHash: "presentation-hash",
    createdAt: "2026-08-13T08:00:00.000Z",
    updatedAt: "2026-08-13T08:30:00.000Z",
    lifecycle: "GENERATED",
    setup: {
      title: "Launch Campaign",
      purpose: "CLIENT_PRESENTATION",
      audience: "Client leadership",
      language: "en-US",
      textDirection: "LTR",
      deckDepth: "STANDARD",
      tone: "Clear and confident",
      template: {
        templateId: "template-client-standard",
        templateKey: "client-standard",
        version: 3,
      },
      selectedSectionKeys: ["OPENING"],
    },
    upstreamSnapshots: {
      campaignBrain: {
        buildId: "brain-build-7",
        buildNumber: 7,
        contentHash: "brain-hash-7",
      },
      creativeFoundation: {
        snapshotId: "foundation-snapshot-4",
        version: 4,
        contentHash: "foundation-hash-4",
      },
      visualDevelopment: {
        artDirection: {
          artDirectionId: "art-direction-2",
          version: 2,
          contentHash: "art-direction-hash-2",
        },
        selectedKeyVisuals: [
          {
            keyVisualVersionId: "key-visual-version-3",
            version: 3,
            selectionVersion: 2,
            manifestHash: "key-visual-manifest-hash-3",
          },
        ],
        moodboard: {
          moodboardId: "moodboard-5",
          version: 5,
          manifestHash: "moodboard-manifest-hash-5",
        },
      },
      finalizedExecutionAssets: [],
    },
    slides: [
      {
        slideId: "slide-1",
        order: 1,
        slideKind: "OPENING",
        layout: { layoutId: "layout-opening", layoutKey: "opening" },
        narrativeRole: "opening",
        title: "A more useful beginning",
        visualIntent: "NO_VISUAL",
        assetPlacements: [],
        evidenceReferenceIds: ["evidence-1"],
        lock: { state: "UNLOCKED", fields: [] },
        contentHash: "slide-hash-1",
      },
    ],
    assetBindings: [],
    evidenceReferences: [
      {
        evidenceReferenceId: "evidence-1",
        sourceType: "CAMPAIGN_BRAIN",
        sourceArtifactVersionId: "brain-build-7",
        claimId: "claim-opening",
      },
    ],
  };
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

function errorCodes(
  presentation: unknown,
  template: unknown = makeTemplate(),
) {
  const result = validateCanonicalPresentation(presentation, template);
  expect(result.valid).toBe(false);
  return result.valid ? [] : result.errors.map((error) => error.code);
}

function addAssetPlacement(
  presentation: CanonicalPresentation,
  placeholderId = "opening-visual",
) {
  presentation.assetBindings.push({
    assetBindingId: "binding-1",
    assetSourceType: "FINALIZED_CAMPAIGN_ASSET",
    assetVersionId: "asset-version-9",
    assetHash: "asset-hash-9",
  });
  presentation.slides[0].visualIntent = "USE_EXISTING_ASSET";
  presentation.slides[0].assetPlacements.push({
    assetPlacementId: "placement-1",
    placeholderId,
    assetBindingId: "binding-1",
    assetSourceType: "FINALIZED_CAMPAIGN_ASSET",
    assetVersionId: "asset-version-9",
    assetHash: "asset-hash-9",
    altText: "Campaign visual",
    fitMode: "COVER",
  });
}

describe("canonical Campaign Presentation contract", () => {
  it("accepts a valid minimal generated Presentation", () => {
    expect(validateCanonicalPresentation(makePresentation(), makeTemplate())).toEqual(
      expect.objectContaining({ valid: true }),
    );
  });

  it("supports Persian RTL and mixed-language AUTO copy as structured metadata", () => {
    const rtl = makePresentation();
    rtl.setup.language = "fa-IR";
    rtl.setup.textDirection = "RTL";
    rtl.setup.title = "ارائه کمپین";
    rtl.slides[0].title = "یک شروع بهتر";
    expect(validateCanonicalPresentation(rtl, makeTemplate()).valid).toBe(true);

    const mixed = makePresentation();
    mixed.setup.language = "fa-IR,en-US";
    mixed.setup.textDirection = "AUTO";
    mixed.slides[0].title = "راه‌اندازی Bextudio برای تیم Brand";
    expect(validateCanonicalPresentation(mixed, makeTemplate()).valid).toBe(
      true,
    );
  });

  it("hashes logical content deterministically and excludes volatile fields", () => {
    const original = makePresentation();
    const reordered = clone(original);
    reordered.updatedAt = "2030-01-01T00:00:00.000Z";
    reordered.createdAt = "2025-01-01T00:00:00.000Z";
    reordered.presentationId = "presentation-copy";
    reordered.campaignId = "campaign-copy";
    reordered.version = 99;
    reordered.setup = {
      selectedSectionKeys: reordered.setup.selectedSectionKeys,
      template: reordered.setup.template,
      tone: reordered.setup.tone,
      deckDepth: reordered.setup.deckDepth,
      textDirection: reordered.setup.textDirection,
      language: reordered.setup.language,
      audience: reordered.setup.audience,
      purpose: reordered.setup.purpose,
      title: reordered.setup.title,
    };

    expect(hashCanonicalPresentation(original)).toBe(
      hashCanonicalPresentation(reordered),
    );
    expect(hashCanonicalPresentationSlide(original.slides[0])).toHaveLength(64);

    const changedTemplate = clone(original);
    changedTemplate.setup.template.version += 1;
    expect(hashCanonicalPresentation(changedTemplate)).not.toBe(
      hashCanonicalPresentation(original),
    );

    const changedUpstream = clone(original);
    changedUpstream.upstreamSnapshots.campaignBrain!.contentHash = "new-brain-hash";
    expect(hashCanonicalPresentation(changedUpstream)).not.toBe(
      hashCanonicalPresentation(original),
    );

    const changedAsset = clone(original);
    addAssetPlacement(changedAsset);
    expect(hashCanonicalPresentation(changedAsset)).not.toBe(
      hashCanonicalPresentation(original),
    );
  });

  it("rejects duplicate slide IDs and duplicate orders", () => {
    const duplicateId = makePresentation();
    duplicateId.slides.push({
      ...clone(duplicateId.slides[0]),
      order: 2,
    });
    expect(errorCodes(duplicateId)).toContain("DUPLICATE_SLIDE_ID");

    const duplicateOrder = makePresentation();
    duplicateOrder.slides.push({
      ...clone(duplicateOrder.slides[0]),
      slideId: "slide-2",
    });
    expect(errorCodes(duplicateOrder)).toContain("DUPLICATE_SLIDE_ORDER");
  });

  it("rejects unknown layouts, placeholders and incompatible asset usage", () => {
    const unknownLayout = makePresentation();
    unknownLayout.slides[0].layout.layoutId = "missing-layout";
    expect(errorCodes(unknownLayout)).toContain("UNKNOWN_LAYOUT");

    const unknownPlaceholder = makePresentation();
    addAssetPlacement(unknownPlaceholder, "missing-placeholder");
    expect(errorCodes(unknownPlaceholder)).toContain("UNKNOWN_PLACEHOLDER");

    const incompatible = makePresentation();
    addAssetPlacement(incompatible, "opening-title");
    expect(errorCodes(incompatible)).toContain(
      "INCOMPATIBLE_PLACEHOLDER_ASSET",
    );
  });

  it("rejects raw base64, public/provider URLs and keeps errors sanitized", () => {
    const base64 = makePresentation();
    base64.setup.userNotes = "data:image/png;base64,private-payload";
    const base64Result = validateCanonicalPresentation(base64, makeTemplate());
    expect(base64Result.valid).toBe(false);
    expect(base64Result.valid ? [] : base64Result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "UNSAFE_EMBEDDED_VALUE" }),
      ]),
    );
    expect(JSON.stringify(base64Result)).not.toContain("private-payload");

    const providerUrl = makePresentation();
    providerUrl.upstreamSnapshots.finalizedExecutionAssets.push({
      assetVersionId: "https://provider.example/private/signed-token",
      assetHash: "asset-hash",
    });
    const providerResult = validateCanonicalPresentation(
      providerUrl,
      makeTemplate(),
    );
    expect(providerResult.valid).toBe(false);
    expect(providerResult.valid ? [] : providerResult.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "UNSAFE_EMBEDDED_VALUE" }),
      ]),
    );
    expect(JSON.stringify(providerResult)).not.toContain("signed-token");

    const embeddedUrl = makePresentation();
    embeddedUrl.setup.userNotes =
      "Do not retain https://provider.example/temporary-output";
    expect(errorCodes(embeddedUrl)).toContain("UNSAFE_EMBEDDED_VALUE");

    const rawBase64 = makePresentation();
    rawBase64.setup.userNotes = `iVBORw0KGgo${"A".repeat(117)}`;
    expect(errorCodes(rawBase64)).toContain("UNSAFE_EMBEDDED_VALUE");

    const longPlainIdentifier = makePresentation();
    longPlainIdentifier.setup.userNotes = "A".repeat(128);
    expect(
      validateCanonicalPresentation(longPlainIdentifier, makeTemplate()).valid,
    ).toBe(true);
  });

  it("enforces required placeholder content and exact Template version", () => {
    const requiredBodyTemplate = makeTemplate();
    requiredBodyTemplate.layouts[0].placeholders.push({
      placeholderId: "opening-body",
      type: "BODY",
      required: true,
      textLengthGuidance: { preferredMaximumCharacters: 240 },
      semanticPurpose: "Opening support",
      order: 3,
      layer: 1,
      bounds: { x: 0.08, y: 0.35, width: 0.42, height: 0.3 },
    });
    expect(errorCodes(makePresentation(), requiredBodyTemplate)).toContain(
      "REQUIRED_PLACEHOLDER_EMPTY",
    );

    const wrongVersion = makePresentation();
    wrongVersion.setup.template.version = 4;
    expect(errorCodes(wrongVersion)).toContain("TEMPLATE_REFERENCE_MISMATCH");

    const missingVersion = makePresentation() as unknown as {
      setup: { template: { version?: number } };
    };
    delete missingVersion.setup.template.version;
    expect(errorCodes(missingVersion)).toContain("MISSING_TEMPLATE_VERSION");
  });

  it("requires exact upstream snapshot pinning for generated Presentations", () => {
    const missingBrain = makePresentation();
    delete missingBrain.upstreamSnapshots.campaignBrain;
    expect(errorCodes(missingBrain)).toContain("MISSING_UPSTREAM_SNAPSHOT");

    const missingKeyVisual = makePresentation();
    missingKeyVisual.upstreamSnapshots.visualDevelopment!.selectedKeyVisuals = [];
    expect(errorCodes(missingKeyVisual)).toContain("MISSING_UPSTREAM_SNAPSHOT");

    const draft = makePresentation();
    draft.lifecycle = "DRAFT";
    draft.upstreamSnapshots = { finalizedExecutionAssets: [] };
    expect(validateCanonicalPresentation(draft, makeTemplate()).valid).toBe(true);
  });

  it("rejects duplicate placeholders, placements, invalid bounds and ordering gaps", () => {
    const duplicatePlaceholderTemplate = makeTemplate();
    duplicatePlaceholderTemplate.layouts[0].placeholders.push(
      clone(duplicatePlaceholderTemplate.layouts[0].placeholders[0]),
    );
    expect(errorCodes(makePresentation(), duplicatePlaceholderTemplate)).toContain(
      "DUPLICATE_PLACEHOLDER_ID",
    );

    const duplicatePlacement = makePresentation();
    addAssetPlacement(duplicatePlacement);
    duplicatePlacement.slides.push({
      ...clone(duplicatePlacement.slides[0]),
      slideId: "slide-2",
      order: 2,
      assetPlacements: [clone(duplicatePlacement.slides[0].assetPlacements[0])],
    });
    expect(errorCodes(duplicatePlacement)).toContain(
      "DUPLICATE_ASSET_PLACEMENT_ID",
    );

    const overfilledPlaceholder = makePresentation();
    addAssetPlacement(overfilledPlaceholder);
    overfilledPlaceholder.assetBindings.push({
      assetBindingId: "binding-2",
      assetSourceType: "FINALIZED_CAMPAIGN_ASSET",
      assetVersionId: "asset-version-10",
      assetHash: "asset-hash-10",
    });
    overfilledPlaceholder.slides[0].assetPlacements.push({
      ...clone(overfilledPlaceholder.slides[0].assetPlacements[0]),
      assetPlacementId: "placement-2",
      assetBindingId: "binding-2",
      assetVersionId: "asset-version-10",
      assetHash: "asset-hash-10",
    });
    expect(errorCodes(overfilledPlaceholder)).toContain(
      "PLACEHOLDER_ITEM_LIMIT_EXCEEDED",
    );

    const invalidBoundsTemplate = makeTemplate();
    invalidBoundsTemplate.layouts[0].placeholders[0].bounds.width = 1;
    expect(errorCodes(makePresentation(), invalidBoundsTemplate)).toContain(
      "INVALID_NORMALIZED_BOUNDS",
    );

    const orderGap = makePresentation();
    orderGap.slides[0].order = 2;
    expect(errorCodes(orderGap)).toEqual(
      expect.arrayContaining([
        "SLIDE_SEQUENCE_MISMATCH",
        "NONCONTIGUOUS_SLIDE_ORDER",
      ]),
    );
  });

  it("rejects invalid lifecycle, direction, missing hashes and invented evidence IDs", () => {
    const invalid = makePresentation() as unknown as Record<string, unknown> & {
      setup: Record<string, unknown>;
      slides: Array<Record<string, unknown>>;
    };
    invalid.lifecycle = "APPROVED";
    invalid.setup.textDirection = "BIDI";
    invalid.slides[0].contentHash = "";
    invalid.slides[0].evidenceReferenceIds = ["invented-citation"];
    expect(errorCodes(invalid)).toEqual(
      expect.arrayContaining([
        "INVALID_LIFECYCLE",
        "INVALID_TEXT_DIRECTION",
        "MISSING_CONTENT_HASH",
        "UNKNOWN_EVIDENCE_REFERENCE",
      ]),
    );
  });

  it("gives HTML and PPTX renderers the same canonical Presentation version", async () => {
    const received: CanonicalPresentation[] = [];
    const metadata = (input: PresentationRendererInput) => ({
      presentationVersion: {
        presentationId: input.presentation.presentationId,
        campaignId: input.presentation.campaignId,
        version: input.presentation.version,
        schemaVersion: input.presentation.schemaVersion,
        contentHash: input.presentation.contentHash,
      },
      rendererVersion: "renderer-contract-test",
      artifactHash: "artifact-hash",
      byteLength: 1,
      generatedAt: "2026-08-13T09:00:00.000Z",
    });
    const htmlRenderer: HtmlPresentationRenderer = {
      async render(input) {
        received.push(input.presentation);
        return {
          ...metadata(input),
          format: "HTML",
          mimeType: "text/html",
        };
      },
    };
    const pptxRenderer: PptxPresentationRenderer = {
      async render(input) {
        received.push(input.presentation);
        return {
          ...metadata(input),
          format: "PPTX",
          mimeType:
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        };
      },
    };
    const input = { presentation: makePresentation(), template: makeTemplate() };

    const [html, pptx] = await Promise.all([
      htmlRenderer.render(input),
      pptxRenderer.render(input),
    ]);

    expect(received).toEqual([input.presentation, input.presentation]);
    expect(html.presentationVersion).toEqual(pptx.presentationVersion);
  });

  it("has no Supabase, OpenAI, browser runtime or service-role dependency", () => {
    for (const filename of contractFiles) {
      const source = readFileSync(
        resolve(
          process.cwd(),
          "features/campaign-studio/proposal-builder",
          filename,
        ),
        "utf8",
      );
      expect(source).not.toMatch(/@supabase|lib\/supabase|\bopenai\b/i);
      expect(source).not.toMatch(/SUPABASE_SERVICE_ROLE_KEY|OPENAI_API_KEY/);
      expect(source).not.toMatch(/\bwindow\b|\bdocument\b|localStorage|sessionStorage/);
    }
  });
});
