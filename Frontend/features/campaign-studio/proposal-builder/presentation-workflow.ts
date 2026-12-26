import { createHash, randomBytes } from "node:crypto";

export const executionTrackKeys = [
  "DIGITAL_MARKETING", "FILM_PRODUCTION", "STRATEGY", "GRAPHIC_ATELIER",
  "ENVIRONMENTAL_MEDIA", "EVENT_MANAGEMENT", "INTERIOR_DESIGN",
  "ADVERTISING_PHOTOGRAPHY", "VFX", "SOUND_MUSIC", "IN_PERSON_MEDIA",
  "SPORTS_SPONSORSHIP", "DIGITAL_PRINT", "THINK_TANK",
] as const;

export type ExecutionTrackKey = (typeof executionTrackKeys)[number];
export type PresentationTrackSource = "BRAINSTORM" | "MANUAL";

export const presentationWorkflowStages = [
  { key: "TRACKS", number: "01", label: "Execution Tracks" },
  { key: "ARCHITECTURE", number: "02", label: "Proposal Architecture" },
  { key: "VISUALS", number: "03", label: "Slide Visual Build" },
  { key: "PUBLISH", number: "04", label: "Review & Publish" },
] as const;

/** The image model receives meaning, never text it may render into artwork. */
export function buildSlideVisualPrompt(input: {
  slideText: string;
  visualBrief: string;
  visualDirection: unknown;
  moodboardGuidance?: Array<{
    caption: string;
    visualRationale: string;
  }>;
}) {
  return [
    "Create one presentation background whose subject and action unmistakably narrate this specific slide.",
    `Slide meaning: ${input.slideText}`,
    `Visual brief: ${input.visualBrief}`,
    `Visual direction: ${JSON.stringify(input.visualDirection)}`,
    `Approved Moodboard guidance: ${JSON.stringify(input.moodboardGuidance ?? [])}`,
    "Use the supplied Moodboard image as STYLE DNA only: inherit its palette, lighting, material texture, lens language and graphic rhythm.",
    "Do not copy the Moodboard's subject, scene or composition. Choose a new, content-specific subject, environment, action, camera angle and spatial composition from this slide meaning and visual brief.",
    "Specificity is mandatory: a viewer should be able to distinguish this slide from every other slide by the image alone. Avoid a generic campaign hero, repeated central-object composition, or a cosmetic variation of the reference image.",
    "Do not render text, logos, watermarks, UI, prices, claims, numbers, or brand names in the image. The slide renderer places exact copy and logos separately.",
  ].join("\n\n");
}

/** Resolves writing direction from the dominant script in the complete slide copy. */
export function presentationTextDirection(text: string): "rtl" | "ltr" {
  const rtlCharacters = text.match(/[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/gu)?.length ?? 0;
  const latinCharacters = text.match(/[A-Za-z]/gu)?.length ?? 0;
  return rtlCharacters > latinCharacters ? "rtl" : "ltr";
}

export function contentHash(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

export function createPublicToken() {
  return randomBytes(32).toString("base64url");
}

export function hashPublicToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
