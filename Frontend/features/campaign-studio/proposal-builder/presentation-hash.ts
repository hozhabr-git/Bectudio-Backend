import "server-only";

import { createHash } from "node:crypto";

import type {
  CanonicalPresentation,
  CanonicalPresentationSlide,
} from "@/features/campaign-studio/proposal-builder/presentation-contract";

type JsonObject = Record<string, unknown>;

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }
  const object = value as JsonObject;
  return `{${Object.keys(object)
    .filter((key) => object[key] !== undefined)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(object[key])}`)
    .join(",")}}`;
}

export function canonicalPresentationSlideHashInput(
  slide: CanonicalPresentationSlide,
) {
  const { contentHash: _contentHash, ...content } = slide;
  void _contentHash;
  return content;
}

export function canonicalPresentationHashInput(
  presentation: CanonicalPresentation,
) {
  const {
    presentationId: _presentationId,
    campaignId: _campaignId,
    version: _version,
    contentHash: _contentHash,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    slides,
    ...content
  } = presentation;
  void _presentationId;
  void _campaignId;
  void _version;
  void _contentHash;
  void _createdAt;
  void _updatedAt;
  return {
    ...content,
    slides: slides.map(canonicalPresentationSlideHashInput),
  };
}

export function serializeCanonicalPresentationHashInput(
  presentation: CanonicalPresentation,
) {
  return canonicalJson(canonicalPresentationHashInput(presentation));
}

export function hashCanonicalPresentationSlide(
  slide: CanonicalPresentationSlide,
) {
  return createHash("sha256")
    .update(canonicalJson(canonicalPresentationSlideHashInput(slide)))
    .digest("hex");
}

export function hashCanonicalPresentation(
  presentation: CanonicalPresentation,
) {
  return createHash("sha256")
    .update(serializeCanonicalPresentationHashInput(presentation))
    .digest("hex");
}
