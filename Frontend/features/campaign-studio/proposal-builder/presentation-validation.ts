import {
  CANONICAL_PRESENTATION_SCHEMA_VERSION,
  presentationAssetFitModes,
  presentationAssetSourceTypes,
  presentationDeckDepths,
  presentationEvidenceSourceTypes,
  presentationLifecycleStates,
  presentationPurposes,
  presentationSlideLockableFields,
  presentationSlideLockStates,
  presentationTextDirections,
  presentationVisualIntents,
  type CanonicalPresentation,
} from "@/features/campaign-studio/proposal-builder/presentation-contract";
import {
  presentationAspectRatios,
  presentationPlaceholderTypes,
  presentationTemplateStatuses,
  type PresentationPlaceholderType,
} from "@/features/campaign-studio/proposal-builder/presentation-template-contract";

export const presentationValidationErrorCodes = [
  "INVALID_PRESENTATION",
  "INVALID_TEMPLATE",
  "INVALID_SCHEMA_VERSION",
  "INVALID_LIFECYCLE",
  "INVALID_TEXT_DIRECTION",
  "INVALID_CONTROLLED_VALUE",
  "MISSING_REQUIRED_VALUE",
  "INVALID_POSITIVE_INTEGER",
  "INVALID_ARRAY",
  "MISSING_CONTENT_HASH",
  "MISSING_TEMPLATE_REFERENCE",
  "MISSING_TEMPLATE_VERSION",
  "TEMPLATE_REFERENCE_MISMATCH",
  "DUPLICATE_LAYOUT_ID",
  "DUPLICATE_LAYOUT_KEY",
  "DUPLICATE_PLACEHOLDER_ID",
  "INVALID_NORMALIZED_BOUNDS",
  "INVALID_NORMALIZED_POINT",
  "UNKNOWN_LAYOUT",
  "LAYOUT_KIND_MISMATCH",
  "DUPLICATE_SLIDE_ID",
  "DUPLICATE_SLIDE_ORDER",
  "NONCONTIGUOUS_SLIDE_ORDER",
  "SLIDE_SEQUENCE_MISMATCH",
  "DUPLICATE_ASSET_BINDING_ID",
  "DUPLICATE_ASSET_PLACEMENT_ID",
  "UNKNOWN_ASSET_BINDING",
  "ASSET_BINDING_MISMATCH",
  "UNKNOWN_PLACEHOLDER",
  "INCOMPATIBLE_PLACEHOLDER_ASSET",
  "REQUIRED_PLACEHOLDER_EMPTY",
  "PLACEHOLDER_ITEM_LIMIT_EXCEEDED",
  "PLACEHOLDER_TEXT_LIMIT_EXCEEDED",
  "DUPLICATE_EVIDENCE_REFERENCE_ID",
  "UNKNOWN_EVIDENCE_REFERENCE",
  "MISSING_UPSTREAM_SNAPSHOT",
  "UNSAFE_EMBEDDED_VALUE",
] as const;

export type PresentationValidationErrorCode =
  (typeof presentationValidationErrorCodes)[number];

export type PresentationValidationIssue = {
  code: PresentationValidationErrorCode;
  path: string;
  message: string;
};

export type PresentationValidationResult =
  | { valid: true; value: CanonicalPresentation }
  | { valid: false; errors: PresentationValidationIssue[] };

type JsonRecord = Record<string, unknown>;

type PlaceholderContext = {
  id: string;
  type: PresentationPlaceholderType | null;
  required: boolean;
  maximumItemCount: number | null;
  hardMaximumCharacters: number | null;
};

type LayoutContext = {
  id: string;
  key: string;
  slideKind: string;
  placeholders: Map<string, PlaceholderContext>;
};

type TemplateContext = {
  id: string | null;
  key: string | null;
  version: number | null;
  layoutsById: Map<string, LayoutContext>;
};

type AssetBindingContext = {
  sourceType: string | null;
  versionId: string | null;
  hash: string | null;
};

const visualPlaceholderTypes = new Set<PresentationPlaceholderType>([
  "IMAGE",
  "LOGO",
  "CHART",
]);

const generatedLifecycleStates = new Set<string>([
  "GENERATED",
  "EVALUATED",
  "READY_TO_PUBLISH",
  "PUBLISHED",
  "STALE",
]);

function isRecord(value: unknown): value is JsonRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function addIssue(
  issues: PresentationValidationIssue[],
  code: PresentationValidationErrorCode,
  path: string,
  message: string,
) {
  issues.push({ code, path, message });
}

function recordAt(
  value: unknown,
  path: string,
  issues: PresentationValidationIssue[],
  code: PresentationValidationErrorCode = "MISSING_REQUIRED_VALUE",
) {
  if (isRecord(value)) return value;
  addIssue(issues, code, path, "A required structured value is missing or invalid.");
  return null;
}

function requiredString(
  record: JsonRecord | null,
  key: string,
  path: string,
  issues: PresentationValidationIssue[],
  code: PresentationValidationErrorCode = "MISSING_REQUIRED_VALUE",
) {
  const value = record?.[key];
  if (typeof value === "string" && value.trim().length > 0) return value;
  addIssue(issues, code, `${path}.${key}`, "A required string value is missing.");
  return null;
}

function optionalString(record: JsonRecord | null, key: string) {
  const value = record?.[key];
  return typeof value === "string" ? value : null;
}

function validateOptionalString(
  record: JsonRecord | null,
  key: string,
  path: string,
  issues: PresentationValidationIssue[],
) {
  const value = record?.[key];
  if (value === undefined || typeof value === "string") return;
  addIssue(
    issues,
    "INVALID_CONTROLLED_VALUE",
    `${path}.${key}`,
    "This optional value must be a string when present.",
  );
}

function validateOptionalNonEmptyString(
  record: JsonRecord | null,
  key: string,
  path: string,
  issues: PresentationValidationIssue[],
) {
  const value = record?.[key];
  if (value === undefined) return;
  if (typeof value === "string" && value.trim().length > 0) return;
  addIssue(
    issues,
    "MISSING_REQUIRED_VALUE",
    `${path}.${key}`,
    "This optional reference must be a non-empty string when present.",
  );
}

function positiveInteger(
  record: JsonRecord | null,
  key: string,
  path: string,
  issues: PresentationValidationIssue[],
  code: PresentationValidationErrorCode = "INVALID_POSITIVE_INTEGER",
) {
  const value = record?.[key];
  if (typeof value === "number" && Number.isInteger(value) && value > 0) {
    return value;
  }
  addIssue(issues, code, `${path}.${key}`, "A positive integer is required.");
  return null;
}

function nonNegativeInteger(
  record: JsonRecord | null,
  key: string,
  path: string,
  issues: PresentationValidationIssue[],
) {
  const value = record?.[key];
  if (typeof value === "number" && Number.isInteger(value) && value >= 0) {
    return value;
  }
  addIssue(
    issues,
    "INVALID_POSITIVE_INTEGER",
    `${path}.${key}`,
    "A non-negative integer is required.",
  );
  return null;
}

function optionalPositiveInteger(
  record: JsonRecord | null,
  key: string,
  path: string,
  issues: PresentationValidationIssue[],
) {
  const value = record?.[key];
  if (value === undefined) return null;
  if (typeof value === "number" && Number.isInteger(value) && value > 0) {
    return value;
  }
  addIssue(
    issues,
    "INVALID_POSITIVE_INTEGER",
    `${path}.${key}`,
    "A positive integer is required when this value is present.",
  );
  return null;
}

function controlledString(
  record: JsonRecord | null,
  key: string,
  allowed: readonly string[],
  path: string,
  issues: PresentationValidationIssue[],
  code: PresentationValidationErrorCode = "INVALID_CONTROLLED_VALUE",
) {
  const value = record?.[key];
  if (typeof value === "string" && allowed.includes(value)) return value;
  addIssue(issues, code, `${path}.${key}`, "The value is outside the supported contract vocabulary.");
  return null;
}

function optionalControlledString(
  record: JsonRecord | null,
  key: string,
  allowed: readonly string[],
  path: string,
  issues: PresentationValidationIssue[],
) {
  if (record?.[key] === undefined) return null;
  return controlledString(record, key, allowed, path, issues);
}

function recordArray(
  value: unknown,
  path: string,
  issues: PresentationValidationIssue[],
) {
  if (!Array.isArray(value)) {
    addIssue(issues, "INVALID_ARRAY", path, "An array is required.");
    return [];
  }
  const records: JsonRecord[] = [];
  value.forEach((item, index) => {
    if (isRecord(item)) {
      records.push(item);
      return;
    }
    addIssue(
      issues,
      "INVALID_ARRAY",
      `${path}[${index}]`,
      "Each array entry must be a structured value.",
    );
  });
  return records;
}

function stringArray(
  value: unknown,
  path: string,
  issues: PresentationValidationIssue[],
) {
  if (!Array.isArray(value)) {
    addIssue(issues, "INVALID_ARRAY", path, "An array of strings is required.");
    return [];
  }
  const strings: string[] = [];
  value.forEach((item, index) => {
    if (typeof item === "string" && item.trim().length > 0) {
      strings.push(item);
      return;
    }
    addIssue(
      issues,
      "INVALID_ARRAY",
      `${path}[${index}]`,
      "Each array entry must be a non-empty string.",
    );
  });
  return strings;
}

function finiteNumber(record: JsonRecord, key: string) {
  const value = record[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function validateBounds(
  value: unknown,
  path: string,
  issues: PresentationValidationIssue[],
) {
  const bounds = isRecord(value) ? value : null;
  const x = bounds ? finiteNumber(bounds, "x") : null;
  const y = bounds ? finiteNumber(bounds, "y") : null;
  const width = bounds ? finiteNumber(bounds, "width") : null;
  const height = bounds ? finiteNumber(bounds, "height") : null;
  const valid =
    x !== null &&
    y !== null &&
    width !== null &&
    height !== null &&
    x >= 0 &&
    y >= 0 &&
    width > 0 &&
    height > 0 &&
    x + width <= 1 &&
    y + height <= 1;
  if (!valid) {
    addIssue(
      issues,
      "INVALID_NORMALIZED_BOUNDS",
      path,
      "Bounds must fit within normalized 0..1 coordinates.",
    );
  }
}

function validateInsets(
  value: unknown,
  path: string,
  issues: PresentationValidationIssue[],
) {
  const insets = isRecord(value) ? value : null;
  const top = insets ? finiteNumber(insets, "top") : null;
  const right = insets ? finiteNumber(insets, "right") : null;
  const bottom = insets ? finiteNumber(insets, "bottom") : null;
  const left = insets ? finiteNumber(insets, "left") : null;
  const valid =
    top !== null &&
    right !== null &&
    bottom !== null &&
    left !== null &&
    [top, right, bottom, left].every((item) => item >= 0 && item <= 1) &&
    top + bottom < 1 &&
    left + right < 1;
  if (!valid) {
    addIssue(
      issues,
      "INVALID_NORMALIZED_BOUNDS",
      path,
      "Insets must define a usable area within normalized 0..1 coordinates.",
    );
  }
}

function validatePoint(
  value: unknown,
  path: string,
  issues: PresentationValidationIssue[],
) {
  const point = isRecord(value) ? value : null;
  const x = point ? finiteNumber(point, "x") : null;
  const y = point ? finiteNumber(point, "y") : null;
  if (x === null || y === null || x < 0 || x > 1 || y < 0 || y > 1) {
    addIssue(
      issues,
      "INVALID_NORMALIZED_POINT",
      path,
      "The point must use normalized 0..1 coordinates.",
    );
  }
}

function validateTemplate(
  templateValue: unknown,
  issues: PresentationValidationIssue[],
): TemplateContext {
  const template = recordAt(
    templateValue,
    "template",
    issues,
    "INVALID_TEMPLATE",
  );
  const id = requiredString(template, "templateId", "template", issues);
  const key = requiredString(template, "templateKey", "template", issues);
  const version = positiveInteger(
    template,
    "version",
    "template",
    issues,
    "MISSING_TEMPLATE_VERSION",
  );
  requiredString(template, "name", "template", issues);
  requiredString(template, "description", "template", issues);
  controlledString(
    template,
    "status",
    presentationTemplateStatuses,
    "template",
    issues,
  );
  controlledString(
    template,
    "aspectRatio",
    presentationAspectRatios,
    "template",
    issues,
  );

  const theme = recordAt(template?.theme, "template.theme", issues);
  requiredString(theme, "headingFontFamily", "template.theme", issues);
  requiredString(theme, "bodyFontFamily", "template.theme", issues);
  requiredString(theme, "primaryTextColor", "template.theme", issues);
  requiredString(theme, "secondaryTextColor", "template.theme", issues);
  requiredString(theme, "backgroundColor", "template.theme", issues);
  stringArray(theme?.accentColors, "template.theme.accentColors", issues);
  if (!Array.isArray(theme?.spacingScale)) {
    addIssue(
      issues,
      "INVALID_ARRAY",
      "template.theme.spacingScale",
      "A numeric spacing scale is required.",
    );
  } else if (
    theme.spacingScale.some(
      (item) => typeof item !== "number" || !Number.isFinite(item) || item < 0,
    )
  ) {
    addIssue(
      issues,
      "INVALID_CONTROLLED_VALUE",
      "template.theme.spacingScale",
      "Spacing values must be finite non-negative numbers.",
    );
  }
  validateInsets(theme?.defaultMargins, "template.theme.defaultMargins", issues);

  const layoutsById = new Map<string, LayoutContext>();
  const layoutKeys = new Set<string>();
  const templatePlaceholders = new Map<string, PlaceholderContext>();
  const layouts = recordArray(template?.layouts, "template.layouts", issues);
  layouts.forEach((layout, layoutIndex) => {
    const path = `template.layouts[${layoutIndex}]`;
    const layoutId = requiredString(layout, "layoutId", path, issues);
    const layoutKey = requiredString(layout, "layoutKey", path, issues);
    const name = requiredString(layout, "name", path, issues);
    const slideKind = requiredString(layout, "slideKind", path, issues);
    void name;
    if (layoutId && layoutsById.has(layoutId)) {
      addIssue(
        issues,
        "DUPLICATE_LAYOUT_ID",
        `${path}.layoutId`,
        "Layout IDs must be unique within a template version.",
      );
    }
    if (layoutKey && layoutKeys.has(layoutKey)) {
      addIssue(
        issues,
        "DUPLICATE_LAYOUT_KEY",
        `${path}.layoutKey`,
        "Layout keys must be unique within a template version.",
      );
    }
    if (layoutKey) layoutKeys.add(layoutKey);

    const placeholders = new Map<string, PlaceholderContext>();
    recordArray(layout.placeholders, `${path}.placeholders`, issues).forEach(
      (placeholder, placeholderIndex) => {
        const placeholderPath = `${path}.placeholders[${placeholderIndex}]`;
        const placeholderId = requiredString(
          placeholder,
          "placeholderId",
          placeholderPath,
          issues,
        );
        const type = controlledString(
          placeholder,
          "type",
          presentationPlaceholderTypes,
          placeholderPath,
          issues,
        ) as PresentationPlaceholderType | null;
        if (typeof placeholder.required !== "boolean") {
          addIssue(
            issues,
            "MISSING_REQUIRED_VALUE",
            `${placeholderPath}.required`,
            "A required/optional flag must be provided.",
          );
        }
        const maximumItemCount = optionalPositiveInteger(
          placeholder,
          "maximumItemCount",
          placeholderPath,
          issues,
        );
        positiveInteger(placeholder, "order", placeholderPath, issues);
        nonNegativeInteger(placeholder, "layer", placeholderPath, issues);
        validateBounds(placeholder.bounds, `${placeholderPath}.bounds`, issues);

        let hardMaximumCharacters: number | null = null;
        if (placeholder.textLengthGuidance !== undefined) {
          const guidance = recordAt(
            placeholder.textLengthGuidance,
            `${placeholderPath}.textLengthGuidance`,
            issues,
          );
          positiveInteger(
            guidance,
            "preferredMaximumCharacters",
            `${placeholderPath}.textLengthGuidance`,
            issues,
          );
          hardMaximumCharacters = optionalPositiveInteger(
            guidance,
            "hardMaximumCharacters",
            `${placeholderPath}.textLengthGuidance`,
            issues,
          );
        }
        if (placeholder.aspectRatioGuidance !== undefined) {
          const ratio = recordAt(
            placeholder.aspectRatioGuidance,
            `${placeholderPath}.aspectRatioGuidance`,
            issues,
          );
          const ratioWidth = ratio ? finiteNumber(ratio, "width") : null;
          const ratioHeight = ratio ? finiteNumber(ratio, "height") : null;
          if (
            ratioWidth === null ||
            ratioHeight === null ||
            ratioWidth <= 0 ||
            ratioHeight <= 0
          ) {
            addIssue(
              issues,
              "INVALID_CONTROLLED_VALUE",
              `${placeholderPath}.aspectRatioGuidance`,
              "Aspect-ratio guidance requires positive dimensions.",
            );
          }
        }
        requiredString(
          placeholder,
          "semanticPurpose",
          placeholderPath,
          issues,
        );
        if (placeholderId && templatePlaceholders.has(placeholderId)) {
          addIssue(
            issues,
            "DUPLICATE_PLACEHOLDER_ID",
            `${placeholderPath}.placeholderId`,
            "Placeholder IDs must be unique within a Template version.",
          );
        }
        if (placeholderId && !placeholders.has(placeholderId)) {
          const context = {
            id: placeholderId,
            type,
            required: placeholder.required === true,
            maximumItemCount,
            hardMaximumCharacters,
          };
          placeholders.set(placeholderId, context);
          if (!templatePlaceholders.has(placeholderId)) {
            templatePlaceholders.set(placeholderId, context);
          }
        }
      },
    );

    if (layout.renderHints !== undefined) {
      const renderHints = recordAt(
        layout.renderHints,
        `${path}.renderHints`,
        issues,
      );
      optionalControlledString(
        renderHints,
        "contentAlignment",
        ["START", "CENTER", "END"],
        `${path}.renderHints`,
        issues,
      );
      optionalControlledString(
        renderHints,
        "textDensity",
        ["LOW", "MEDIUM", "HIGH"],
        `${path}.renderHints`,
        issues,
      );
      optionalControlledString(
        renderHints,
        "visualEmphasis",
        ["TEXT", "BALANCED", "VISUAL"],
        `${path}.renderHints`,
        issues,
      );
      if (
        renderHints?.allowFullBleed !== undefined &&
        typeof renderHints.allowFullBleed !== "boolean"
      ) {
        addIssue(
          issues,
          "INVALID_CONTROLLED_VALUE",
          `${path}.renderHints.allowFullBleed`,
          "Full-bleed behavior must be a boolean when present.",
        );
      }
    }

    if (layoutId && layoutKey && slideKind && !layoutsById.has(layoutId)) {
      layoutsById.set(layoutId, {
        id: layoutId,
        key: layoutKey,
        slideKind,
        placeholders,
      });
    }
  });

  recordArray(template?.logoSlots, "template.logoSlots", issues).forEach(
    (slot, index) => {
      const path = `template.logoSlots[${index}]`;
      requiredString(slot, "slotId", path, issues);
      controlledString(slot, "kind", ["BRAND", "AGENCY_PARTNER"], path, issues);
      if (typeof slot.required !== "boolean") {
        addIssue(
          issues,
          "MISSING_REQUIRED_VALUE",
          `${path}.required`,
          "A required/optional flag must be provided.",
        );
      }
      const placeholderIds = stringArray(
        slot.placeholderIds,
        `${path}.placeholderIds`,
        issues,
      );
      placeholderIds.forEach((placeholderId, placeholderIndex) => {
        const placeholder = templatePlaceholders.get(placeholderId);
        if (!placeholder) {
          addIssue(
            issues,
            "UNKNOWN_PLACEHOLDER",
            `${path}.placeholderIds[${placeholderIndex}]`,
            "Logo slots must reference a placeholder in this Template version.",
          );
        } else if (placeholder.type !== "LOGO") {
          addIssue(
            issues,
            "INCOMPATIBLE_PLACEHOLDER_ASSET",
            `${path}.placeholderIds[${placeholderIndex}]`,
            "Logo slots may reference only LOGO placeholders.",
          );
        }
      });
    },
  );
  const footer = recordAt(template?.footer, "template.footer", issues);
  controlledString(
    footer,
    "mode",
    ["NONE", "TEMPLATE_DEFAULT", "PRESENTATION_TITLE"],
    "template.footer",
    issues,
  );
  if (typeof footer?.showOnFirstSlide !== "boolean") {
    addIssue(
      issues,
      "MISSING_REQUIRED_VALUE",
      "template.footer.showOnFirstSlide",
      "The first-slide footer behavior must be explicit.",
    );
  }
  const pageNumbers = recordAt(
    template?.pageNumbers,
    "template.pageNumbers",
    issues,
  );
  if (typeof pageNumbers?.enabled !== "boolean") {
    addIssue(
      issues,
      "MISSING_REQUIRED_VALUE",
      "template.pageNumbers.enabled",
      "The page-number behavior must be explicit.",
    );
  }
  if (typeof pageNumbers?.showOnFirstSlide !== "boolean") {
    addIssue(
      issues,
      "MISSING_REQUIRED_VALUE",
      "template.pageNumbers.showOnFirstSlide",
      "The first-slide page-number behavior must be explicit.",
    );
  }
  controlledString(
    pageNumbers,
    "format",
    ["NUMBER", "NUMBER_OF_TOTAL"],
    "template.pageNumbers",
    issues,
  );

  return { id, key, version, layoutsById };
}

function validateSnapshotHash(
  record: JsonRecord | null,
  hashKey: string,
  path: string,
  issues: PresentationValidationIssue[],
) {
  requiredString(record, hashKey, path, issues, "MISSING_CONTENT_HASH");
}

function validateUpstreamSnapshots(
  presentation: JsonRecord,
  lifecycle: string | null,
  issues: PresentationValidationIssue[],
) {
  const required = lifecycle !== null && generatedLifecycleStates.has(lifecycle);
  const upstream = recordAt(
    presentation.upstreamSnapshots,
    "presentation.upstreamSnapshots",
    issues,
  );

  const campaignBrainValue = upstream?.campaignBrain;
  if (required && !isRecord(campaignBrainValue)) {
    addIssue(
      issues,
      "MISSING_UPSTREAM_SNAPSHOT",
      "presentation.upstreamSnapshots.campaignBrain",
      "Generated presentations require a pinned Campaign Brain snapshot.",
    );
  }
  if (isRecord(campaignBrainValue)) {
    requiredString(
      campaignBrainValue,
      "buildId",
      "presentation.upstreamSnapshots.campaignBrain",
      issues,
    );
    positiveInteger(
      campaignBrainValue,
      "buildNumber",
      "presentation.upstreamSnapshots.campaignBrain",
      issues,
    );
    validateSnapshotHash(
      campaignBrainValue,
      "contentHash",
      "presentation.upstreamSnapshots.campaignBrain",
      issues,
    );
  } else if (campaignBrainValue !== undefined && !required) {
    addIssue(
      issues,
      "MISSING_UPSTREAM_SNAPSHOT",
      "presentation.upstreamSnapshots.campaignBrain",
      "The optional Campaign Brain snapshot must be a structured reference.",
    );
  }

  const foundationValue = upstream?.creativeFoundation;
  if (required && !isRecord(foundationValue)) {
    addIssue(
      issues,
      "MISSING_UPSTREAM_SNAPSHOT",
      "presentation.upstreamSnapshots.creativeFoundation",
      "Generated Proposals require a pinned Approved Strategy.",
    );
  }
  if (isRecord(foundationValue)) {
    requiredString(
      foundationValue,
      "snapshotId",
      "presentation.upstreamSnapshots.creativeFoundation",
      issues,
    );
    positiveInteger(
      foundationValue,
      "version",
      "presentation.upstreamSnapshots.creativeFoundation",
      issues,
    );
    validateSnapshotHash(
      foundationValue,
      "contentHash",
      "presentation.upstreamSnapshots.creativeFoundation",
      issues,
    );
  } else if (foundationValue !== undefined && !required) {
    addIssue(
      issues,
      "MISSING_UPSTREAM_SNAPSHOT",
      "presentation.upstreamSnapshots.creativeFoundation",
      "The optional Approved Strategy must be a structured reference.",
    );
  }

  const visualValue = upstream?.visualDevelopment;
  if (required && !isRecord(visualValue)) {
    addIssue(
      issues,
      "MISSING_UPSTREAM_SNAPSHOT",
      "presentation.upstreamSnapshots.visualDevelopment",
      "Generated presentations require pinned Visual Development snapshots.",
    );
  }
  if (isRecord(visualValue)) {
    const artDirection = recordAt(
      visualValue.artDirection,
      "presentation.upstreamSnapshots.visualDevelopment.artDirection",
      issues,
    );
    requiredString(
      artDirection,
      "artDirectionId",
      "presentation.upstreamSnapshots.visualDevelopment.artDirection",
      issues,
    );
    positiveInteger(
      artDirection,
      "version",
      "presentation.upstreamSnapshots.visualDevelopment.artDirection",
      issues,
    );
    validateSnapshotHash(
      artDirection,
      "contentHash",
      "presentation.upstreamSnapshots.visualDevelopment.artDirection",
      issues,
    );

    const keyVisuals = recordArray(
      visualValue.selectedKeyVisuals,
      "presentation.upstreamSnapshots.visualDevelopment.selectedKeyVisuals",
      issues,
    );
    if (required && keyVisuals.length === 0) {
      addIssue(
        issues,
        "MISSING_UPSTREAM_SNAPSHOT",
        "presentation.upstreamSnapshots.visualDevelopment.selectedKeyVisuals",
        "Generated presentations require at least one selected Key Visual version.",
      );
    }
    keyVisuals.forEach((keyVisual, index) => {
      const path = `presentation.upstreamSnapshots.visualDevelopment.selectedKeyVisuals[${index}]`;
      requiredString(keyVisual, "keyVisualVersionId", path, issues);
      positiveInteger(keyVisual, "version", path, issues);
      positiveInteger(keyVisual, "selectionVersion", path, issues);
      validateSnapshotHash(keyVisual, "manifestHash", path, issues);
    });

    const moodboard = recordAt(
      visualValue.moodboard,
      "presentation.upstreamSnapshots.visualDevelopment.moodboard",
      issues,
    );
    requiredString(
      moodboard,
      "moodboardId",
      "presentation.upstreamSnapshots.visualDevelopment.moodboard",
      issues,
    );
    positiveInteger(
      moodboard,
      "version",
      "presentation.upstreamSnapshots.visualDevelopment.moodboard",
      issues,
    );
    validateSnapshotHash(
      moodboard,
      "manifestHash",
      "presentation.upstreamSnapshots.visualDevelopment.moodboard",
      issues,
    );
  } else if (visualValue !== undefined && !required) {
    addIssue(
      issues,
      "MISSING_UPSTREAM_SNAPSHOT",
      "presentation.upstreamSnapshots.visualDevelopment",
      "The optional Visual Development snapshot must be a structured reference.",
    );
  }

  recordArray(
    upstream?.finalizedExecutionAssets,
    "presentation.upstreamSnapshots.finalizedExecutionAssets",
    issues,
  ).forEach((asset, index) => {
    const path = `presentation.upstreamSnapshots.finalizedExecutionAssets[${index}]`;
    requiredString(asset, "assetVersionId", path, issues);
    validateSnapshotHash(asset, "assetHash", path, issues);
    validateOptionalNonEmptyString(asset, "evaluationId", path, issues);
    validateOptionalNonEmptyString(asset, "evaluationRunId", path, issues);
    validateOptionalNonEmptyString(
      asset,
      "finalizationReferenceId",
      path,
      issues,
    );
  });
}

function validateSetupAssetReference(
  setup: JsonRecord | null,
  field: "brandLogo" | "agencyPartnerLogo",
  bindings: Map<string, AssetBindingContext>,
  issues: PresentationValidationIssue[],
) {
  if (setup?.[field] === undefined) return;
  const path = `presentation.setup.${field}`;
  const reference = recordAt(setup[field], path, issues);
  const bindingId = requiredString(reference, "assetBindingId", path, issues);
  const versionId = requiredString(reference, "assetVersionId", path, issues);
  const hash = requiredString(
    reference,
    "assetHash",
    path,
    issues,
    "MISSING_CONTENT_HASH",
  );
  if (!bindingId) return;
  const binding = bindings.get(bindingId);
  if (!binding) {
    addIssue(
      issues,
      "UNKNOWN_ASSET_BINDING",
      `${path}.assetBindingId`,
      "The setup asset must reference a declared immutable Asset Version binding.",
    );
  } else if (
    binding.sourceType !== "BRAND_ASSET" ||
    binding.versionId !== versionId ||
    binding.hash !== hash
  ) {
    addIssue(
      issues,
      "ASSET_BINDING_MISMATCH",
      path,
      "The setup asset reference must match its declared Asset Version binding.",
    );
  }
}

function placeholderText(
  type: PresentationPlaceholderType,
  slide: JsonRecord,
) {
  if (type === "TITLE") return optionalString(slide, "title") ?? "";
  if (type === "SUBTITLE") return optionalString(slide, "subtitle") ?? "";
  if (type === "BODY") return optionalString(slide, "body") ?? "";
  return "";
}

function requiredPlaceholderHasContent(
  placeholder: PlaceholderContext,
  slide: JsonRecord,
  placementPlaceholderIds: Set<string>,
  template: JsonRecord | null,
) {
  if (["TITLE", "SUBTITLE", "BODY"].includes(placeholder.type ?? "")) {
    return placeholderText(placeholder.type!, slide).trim().length > 0;
  }
  if (placeholder.type === "BULLETS") {
    return Array.isArray(slide.bullets) && slide.bullets.length > 0;
  }
  if (visualPlaceholderTypes.has(placeholder.type!)) {
    return placementPlaceholderIds.has(placeholder.id);
  }
  if (placeholder.type === "FOOTER") {
    return isRecord(template?.footer) && template.footer.mode !== "NONE";
  }
  if (placeholder.type === "PAGE_NUMBER") {
    return isRecord(template?.pageNumbers) && template.pageNumbers.enabled === true;
  }
  return false;
}

function scanUnsafeValues(
  value: unknown,
  path: string,
  issues: PresentationValidationIssue[],
  seen: WeakSet<object>,
) {
  if (typeof value === "string") {
    const trimmed = value.trim();
    const compact = trimmed.replace(/\s/g, "");
    const looksLikeRawFileBase64 =
      compact.length >= 128 &&
      compact.length % 4 === 0 &&
      /^[a-z0-9+/]+={0,2}$/i.test(compact) &&
      (/^(?:iVBORw0KGgo|\/9j\/|R0lGOD|UklGR|PHN2Zy|JVBER|Qk)/.test(
        compact,
      ) || compact.length >= 1024);
    if (
      /(?:^|[^a-z])(?:data|blob|file|https?):/i.test(trimmed) ||
      /;base64,/i.test(trimmed) ||
      looksLikeRawFileBase64
    ) {
      addIssue(
        issues,
        "UNSAFE_EMBEDDED_VALUE",
        path,
        "Canonical presentations may contain only immutable identifiers and hashes, never embedded bytes or URLs.",
      );
    }
    return;
  }
  if (!value || typeof value !== "object" || seen.has(value)) return;
  seen.add(value);
  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      scanUnsafeValues(item, `${path}[${index}]`, issues, seen),
    );
    return;
  }
  Object.entries(value).forEach(([key, item]) =>
    scanUnsafeValues(item, `${path}.${key}`, issues, seen),
  );
}

export function validateCanonicalPresentation(
  presentationValue: unknown,
  templateValue: unknown,
): PresentationValidationResult {
  const issues: PresentationValidationIssue[] = [];
  const templateContext = validateTemplate(templateValue, issues);
  const template = isRecord(templateValue) ? templateValue : null;
  const presentation = recordAt(
    presentationValue,
    "presentation",
    issues,
    "INVALID_PRESENTATION",
  );
  if (!presentation) return { valid: false, errors: issues };

  requiredString(presentation, "presentationId", "presentation", issues);
  requiredString(presentation, "campaignId", "presentation", issues);
  positiveInteger(presentation, "version", "presentation", issues);
  const schemaVersion = requiredString(
    presentation,
    "schemaVersion",
    "presentation",
    issues,
  );
  if (
    schemaVersion &&
    schemaVersion !== CANONICAL_PRESENTATION_SCHEMA_VERSION
  ) {
    addIssue(
      issues,
      "INVALID_SCHEMA_VERSION",
      "presentation.schemaVersion",
      "The canonical Proposal schema version is not supported.",
    );
  }
  requiredString(
    presentation,
    "contentHash",
    "presentation",
    issues,
    "MISSING_CONTENT_HASH",
  );
  requiredString(presentation, "createdAt", "presentation", issues);
  requiredString(presentation, "updatedAt", "presentation", issues);
  const lifecycle = controlledString(
    presentation,
    "lifecycle",
    presentationLifecycleStates,
    "presentation",
    issues,
    "INVALID_LIFECYCLE",
  );

  const setup = recordAt(presentation.setup, "presentation.setup", issues);
  requiredString(setup, "title", "presentation.setup", issues);
  validateOptionalString(setup, "subtitle", "presentation.setup", issues);
  controlledString(
    setup,
    "purpose",
    presentationPurposes,
    "presentation.setup",
    issues,
  );
  requiredString(setup, "audience", "presentation.setup", issues);
  requiredString(setup, "language", "presentation.setup", issues);
  controlledString(
    setup,
    "textDirection",
    presentationTextDirections,
    "presentation.setup",
    issues,
    "INVALID_TEXT_DIRECTION",
  );
  controlledString(
    setup,
    "deckDepth",
    presentationDeckDepths,
    "presentation.setup",
    issues,
  );
  requiredString(setup, "tone", "presentation.setup", issues);
  validateOptionalString(setup, "userNotes", "presentation.setup", issues);
  stringArray(
    setup?.selectedSectionKeys,
    "presentation.setup.selectedSectionKeys",
    issues,
  );

  const templateReference = recordAt(
    setup?.template,
    "presentation.setup.template",
    issues,
    "MISSING_TEMPLATE_REFERENCE",
  );
  const referencedTemplateId = requiredString(
    templateReference,
    "templateId",
    "presentation.setup.template",
    issues,
    "MISSING_TEMPLATE_REFERENCE",
  );
  const referencedTemplateKey = requiredString(
    templateReference,
    "templateKey",
    "presentation.setup.template",
    issues,
    "MISSING_TEMPLATE_REFERENCE",
  );
  const referencedTemplateVersion = positiveInteger(
    templateReference,
    "version",
    "presentation.setup.template",
    issues,
    "MISSING_TEMPLATE_VERSION",
  );
  if (
    referencedTemplateId &&
    referencedTemplateKey &&
    referencedTemplateVersion &&
    (referencedTemplateId !== templateContext.id ||
      referencedTemplateKey !== templateContext.key ||
      referencedTemplateVersion !== templateContext.version)
  ) {
    addIssue(
      issues,
      "TEMPLATE_REFERENCE_MISMATCH",
      "presentation.setup.template",
      "The Proposal must pin the exact supplied Template version.",
    );
  }

  validateUpstreamSnapshots(presentation, lifecycle, issues);

  const bindings = new Map<string, AssetBindingContext>();
  recordArray(
    presentation.assetBindings,
    "presentation.assetBindings",
    issues,
  ).forEach((binding, index) => {
    const path = `presentation.assetBindings[${index}]`;
    const bindingId = requiredString(binding, "assetBindingId", path, issues);
    const sourceType = controlledString(
      binding,
      "assetSourceType",
      presentationAssetSourceTypes,
      path,
      issues,
    );
    const versionId = requiredString(binding, "assetVersionId", path, issues);
    const hash = requiredString(
      binding,
      "assetHash",
      path,
      issues,
      "MISSING_CONTENT_HASH",
    );
    if (bindingId && bindings.has(bindingId)) {
      addIssue(
        issues,
        "DUPLICATE_ASSET_BINDING_ID",
        `${path}.assetBindingId`,
        "Asset binding IDs must be unique within a Proposal version.",
      );
    }
    if (bindingId && !bindings.has(bindingId)) {
      bindings.set(bindingId, { sourceType, versionId, hash });
    }
  });
  validateSetupAssetReference(setup, "brandLogo", bindings, issues);
  validateSetupAssetReference(setup, "agencyPartnerLogo", bindings, issues);

  const evidenceIds = new Set<string>();
  recordArray(
    presentation.evidenceReferences,
    "presentation.evidenceReferences",
    issues,
  ).forEach((evidence, index) => {
    const path = `presentation.evidenceReferences[${index}]`;
    const evidenceId = requiredString(
      evidence,
      "evidenceReferenceId",
      path,
      issues,
    );
    controlledString(
      evidence,
      "sourceType",
      presentationEvidenceSourceTypes,
      path,
      issues,
    );
    requiredString(evidence, "sourceArtifactVersionId", path, issues);
    validateOptionalNonEmptyString(evidence, "claimId", path, issues);
    validateOptionalNonEmptyString(
      evidence,
      "slideElementReference",
      path,
      issues,
    );
    if (evidenceId && evidenceIds.has(evidenceId)) {
      addIssue(
        issues,
        "DUPLICATE_EVIDENCE_REFERENCE_ID",
        `${path}.evidenceReferenceId`,
        "Evidence reference IDs must be unique and validated once.",
      );
    }
    if (evidenceId) evidenceIds.add(evidenceId);
  });

  const slideIds = new Set<string>();
  const slideOrders = new Set<number>();
  const placementIds = new Set<string>();
  const slides = recordArray(presentation.slides, "presentation.slides", issues);
  if (slides.length === 0) {
    addIssue(
      issues,
      "MISSING_REQUIRED_VALUE",
      "presentation.slides",
      "A canonical Proposal requires at least one slide.",
    );
  }
  slides.forEach((slide, slideIndex) => {
    const path = `presentation.slides[${slideIndex}]`;
    const slideId = requiredString(slide, "slideId", path, issues);
    const order = positiveInteger(slide, "order", path, issues);
    const slideKind = requiredString(slide, "slideKind", path, issues);
    requiredString(slide, "narrativeRole", path, issues);
    requiredString(slide, "title", path, issues);
    validateOptionalString(slide, "subtitle", path, issues);
    validateOptionalString(slide, "body", path, issues);
    validateOptionalString(slide, "speakerNotes", path, issues);
    if (slide.bullets !== undefined) {
      stringArray(slide.bullets, `${path}.bullets`, issues);
    }
    controlledString(
      slide,
      "visualIntent",
      presentationVisualIntents,
      path,
      issues,
    );
    requiredString(
      slide,
      "contentHash",
      path,
      issues,
      "MISSING_CONTENT_HASH",
    );
    if (slideId && slideIds.has(slideId)) {
      addIssue(
        issues,
        "DUPLICATE_SLIDE_ID",
        `${path}.slideId`,
        "Slide IDs must be unique within a Proposal version.",
      );
    }
    if (slideId) slideIds.add(slideId);
    if (order && slideOrders.has(order)) {
      addIssue(
        issues,
        "DUPLICATE_SLIDE_ORDER",
        `${path}.order`,
        "Slide order values must be unique.",
      );
    }
    if (order) {
      slideOrders.add(order);
      if (order !== slideIndex + 1) {
        addIssue(
          issues,
          "SLIDE_SEQUENCE_MISMATCH",
          `${path}.order`,
          "Slide array order must match its explicit contiguous order value.",
        );
      }
    }

    const layoutReference = recordAt(
      slide.layout,
      `${path}.layout`,
      issues,
      "MISSING_TEMPLATE_REFERENCE",
    );
    const layoutId = requiredString(
      layoutReference,
      "layoutId",
      `${path}.layout`,
      issues,
      "MISSING_TEMPLATE_REFERENCE",
    );
    const layoutKey = requiredString(
      layoutReference,
      "layoutKey",
      `${path}.layout`,
      issues,
      "MISSING_TEMPLATE_REFERENCE",
    );
    const layout = layoutId
      ? templateContext.layoutsById.get(layoutId) ?? null
      : null;
    if (!layout || layout.key !== layoutKey) {
      addIssue(
        issues,
        "UNKNOWN_LAYOUT",
        `${path}.layout`,
        "The slide must reference a layout from the exact Template version.",
      );
    } else if (slideKind && layout.slideKind !== slideKind) {
      addIssue(
        issues,
        "LAYOUT_KIND_MISMATCH",
        `${path}.slideKind`,
        "The slide kind must match the selected layout contract.",
      );
    }

    const placementPlaceholderIds = new Set<string>();
    const placementCountsByPlaceholder = new Map<string, number>();
    recordArray(slide.assetPlacements, `${path}.assetPlacements`, issues).forEach(
      (placement, placementIndex) => {
        const placementPath = `${path}.assetPlacements[${placementIndex}]`;
        const placementId = requiredString(
          placement,
          "assetPlacementId",
          placementPath,
          issues,
        );
        const placeholderId = requiredString(
          placement,
          "placeholderId",
          placementPath,
          issues,
        );
        const bindingId = requiredString(
          placement,
          "assetBindingId",
          placementPath,
          issues,
        );
        const sourceType = controlledString(
          placement,
          "assetSourceType",
          presentationAssetSourceTypes,
          placementPath,
          issues,
        );
        const versionId = requiredString(
          placement,
          "assetVersionId",
          placementPath,
          issues,
        );
        const hash = requiredString(
          placement,
          "assetHash",
          placementPath,
          issues,
          "MISSING_CONTENT_HASH",
        );
        requiredString(placement, "altText", placementPath, issues);
        controlledString(
          placement,
          "fitMode",
          presentationAssetFitModes,
          placementPath,
          issues,
        );
        if (placement.crop !== undefined) {
          validateBounds(placement.crop, `${placementPath}.crop`, issues);
        }
        if (placement.focalPoint !== undefined) {
          validatePoint(
            placement.focalPoint,
            `${placementPath}.focalPoint`,
            issues,
          );
        }
        if (placementId && placementIds.has(placementId)) {
          addIssue(
            issues,
            "DUPLICATE_ASSET_PLACEMENT_ID",
            `${placementPath}.assetPlacementId`,
            "Asset placement IDs must be unique within a Proposal version.",
          );
        }
        if (placementId) placementIds.add(placementId);
        if (placeholderId) {
          placementPlaceholderIds.add(placeholderId);
          placementCountsByPlaceholder.set(
            placeholderId,
            (placementCountsByPlaceholder.get(placeholderId) ?? 0) + 1,
          );
        }

        const placeholder =
          layout && placeholderId
            ? layout.placeholders.get(placeholderId) ?? null
            : null;
        if (!placeholder) {
          addIssue(
            issues,
            "UNKNOWN_PLACEHOLDER",
            `${placementPath}.placeholderId`,
            "The asset placement must target a placeholder in the selected layout.",
          );
        } else if (
          !placeholder.type ||
          !visualPlaceholderTypes.has(placeholder.type) ||
          (placeholder.type === "LOGO" && sourceType !== "BRAND_ASSET")
        ) {
          addIssue(
            issues,
            "INCOMPATIBLE_PLACEHOLDER_ASSET",
            `${placementPath}.placeholderId`,
            "The asset source is incompatible with the selected placeholder type.",
          );
        }

        const binding = bindingId ? bindings.get(bindingId) : null;
        if (!binding) {
          addIssue(
            issues,
            "UNKNOWN_ASSET_BINDING",
            `${placementPath}.assetBindingId`,
            "The placement must reference a declared immutable Asset Version binding.",
          );
        } else if (
          binding.sourceType !== sourceType ||
          binding.versionId !== versionId ||
          binding.hash !== hash
        ) {
          addIssue(
            issues,
            "ASSET_BINDING_MISMATCH",
            placementPath,
            "The placement must exactly match its declared Asset Version binding.",
          );
        }
      },
    );

    stringArray(
      slide.evidenceReferenceIds,
      `${path}.evidenceReferenceIds`,
      issues,
    ).forEach((evidenceId, evidenceIndex) => {
      if (!evidenceIds.has(evidenceId)) {
        addIssue(
          issues,
          "UNKNOWN_EVIDENCE_REFERENCE",
          `${path}.evidenceReferenceIds[${evidenceIndex}]`,
          "Slides may reference only declared validated evidence records.",
        );
      }
    });

    const lock = recordAt(slide.lock, `${path}.lock`, issues);
    controlledString(
      lock,
      "state",
      presentationSlideLockStates,
      `${path}.lock`,
      issues,
    );
    stringArray(lock?.fields, `${path}.lock.fields`, issues).forEach(
      (field, fieldIndex) => {
        if (!presentationSlideLockableFields.includes(field as never)) {
          addIssue(
            issues,
            "INVALID_CONTROLLED_VALUE",
            `${path}.lock.fields[${fieldIndex}]`,
            "The lock field is outside the supported contract vocabulary.",
          );
        }
      },
    );
    validateOptionalString(lock, "reason", `${path}.lock`, issues);

    if (layout) {
      layout.placeholders.forEach((placeholder) => {
        const placeholderPath = `${path}.layout.placeholders.${placeholder.id}`;
        if (
          placeholder.required &&
          !requiredPlaceholderHasContent(
            placeholder,
            slide,
            placementPlaceholderIds,
            template,
          )
        ) {
          addIssue(
            issues,
            "REQUIRED_PLACEHOLDER_EMPTY",
            placeholderPath,
            "A required layout placeholder has no canonical slide content.",
          );
        }
        if (
          placeholder.type === "BULLETS" &&
          placeholder.maximumItemCount !== null &&
          Array.isArray(slide.bullets) &&
          slide.bullets.length > placeholder.maximumItemCount
        ) {
          addIssue(
            issues,
            "PLACEHOLDER_ITEM_LIMIT_EXCEEDED",
            placeholderPath,
            "Slide content exceeds the placeholder item limit.",
          );
        }
        if (
          visualPlaceholderTypes.has(placeholder.type!) &&
          placeholder.maximumItemCount !== null &&
          (placementCountsByPlaceholder.get(placeholder.id) ?? 0) >
            placeholder.maximumItemCount
        ) {
          addIssue(
            issues,
            "PLACEHOLDER_ITEM_LIMIT_EXCEEDED",
            placeholderPath,
            "Asset placements exceed the placeholder item limit.",
          );
        }
        if (
          placeholder.hardMaximumCharacters !== null &&
          ["TITLE", "SUBTITLE", "BODY"].includes(placeholder.type ?? "") &&
          placeholderText(placeholder.type!, slide).length >
            placeholder.hardMaximumCharacters
        ) {
          addIssue(
            issues,
            "PLACEHOLDER_TEXT_LIMIT_EXCEEDED",
            placeholderPath,
            "Slide content exceeds the placeholder hard text limit.",
          );
        }
      });
    }
  });

  if (
    slideOrders.size > 0 &&
    [...slideOrders].sort((left, right) => left - right).some(
      (order, index) => order !== index + 1,
    )
  ) {
    addIssue(
      issues,
      "NONCONTIGUOUS_SLIDE_ORDER",
      "presentation.slides",
      "Slide order must be contiguous and begin at one.",
    );
  }

  scanUnsafeValues(presentationValue, "presentation", issues, new WeakSet());
  scanUnsafeValues(templateValue, "template", issues, new WeakSet());

  if (issues.length > 0) return { valid: false, errors: issues };
  return { valid: true, value: presentationValue as CanonicalPresentation };
}

export class CanonicalPresentationValidationError extends Error {
  readonly issues: PresentationValidationIssue[];

  constructor(issues: PresentationValidationIssue[]) {
    super(`Canonical Proposal validation failed with ${issues.length} issue(s).`);
    this.name = "CanonicalPresentationValidationError";
    this.issues = issues;
  }
}

export function assertCanonicalPresentation(
  presentationValue: unknown,
  templateValue: unknown,
): asserts presentationValue is CanonicalPresentation {
  const result = validateCanonicalPresentation(presentationValue, templateValue);
  if (!result.valid) {
    throw new CanonicalPresentationValidationError(result.errors);
  }
}
