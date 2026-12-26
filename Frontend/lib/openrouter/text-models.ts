import "server-only";

import { readTrimmedRuntimeEnv } from "@/lib/env/runtime";
import { TEXT_MODELS } from "@/lib/openrouter/models";
import { getOpenRouterRequestHeaders } from "@/lib/openrouter/client";

export type OpenRouterTextModelChoice = {
  id: string;
  label: string;
};

type OpenRouterModelRow = {
  id?: unknown;
  name?: unknown;
  created?: unknown;
  pricing?: { prompt?: unknown };
  architecture?: {
    modality?: unknown;
    output_modalities?: unknown;
  };
};

type RankedModel = {
  id: string;
  created: number;
  prompt: number;
};

const LLM_FAMILIES = [
  {
    label: "Claude Opus",
    fallback: "anthropic/claude-opus-5.5",
    matches: (id: string) => /^anthropic\/claude-opus(?:[./:_-]|$)/i.test(id),
  },
  {
    label: "Claude Sonnet",
    fallback: "anthropic/claude-sonnet-5.5",
    matches: (id: string) => /^anthropic\/claude-sonnet(?:[./:_-]|$)/i.test(id),
  },
  {
    label: "GPT 5",
    fallback: "openai/gpt-5.6-sol",
    matches: (id: string) => /^openai\/gpt-5(?:[./:_-]|$)/i.test(id),
  },
] as const;

function outputsText(row: OpenRouterModelRow) {
  const modality =
    typeof row.architecture?.modality === "string" ? row.architecture.modality : "";
  if (modality.endsWith("->image") || modality.endsWith("->video")) return false;
  const outputs = Array.isArray(row.architecture?.output_modalities)
    ? row.architecture.output_modalities.filter((item) => typeof item === "string")
    : [];
  if (outputs.includes("image") && !outputs.includes("text")) return false;
  if (outputs.length > 0) return outputs.includes("text");
  return modality.includes("text");
}

function variantId(id: string) {
  return (
    /:(?:free|extended|thinking|nitro|floor|online|beta|batch)\b/i.test(id) ||
    /^~/.test(id) ||
    /(?:image|codex|embed|audio|nano|mini)\b/i.test(id)
  );
}

function proId(id: string) {
  return /(?:[:/-])pro(?:[:/]|$)/i.test(id);
}

function versionScore(id: string) {
  const match = id.match(/(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : 0;
}

function snapshotDate(id: string) {
  const match = id.match(/[:\-](20\d{6})(?:$|:)/);
  return match ? Number(match[1]) : 0;
}

function createdAt(row: OpenRouterModelRow) {
  return typeof row.created === "number" && Number.isFinite(row.created) ? row.created : 0;
}

function promptPrice(row: OpenRouterModelRow) {
  const raw = row.pricing?.prompt;
  const price = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw) : 0;
  return Number.isFinite(price) ? price : 0;
}

function newest(rows: RankedModel[]) {
  return [...rows].sort((left, right) => {
    const plain = Number(!variantId(right.id)) - Number(!variantId(left.id));
    if (plain !== 0) return plain;
    const version = versionScore(right.id) - versionScore(left.id);
    if (version !== 0) return version;
    const pro = Number(proId(left.id)) - Number(proId(right.id));
    if (pro !== 0) return pro;
    const price = right.prompt - left.prompt;
    if (price !== 0) return price;
    const created = right.created - left.created;
    if (created !== 0) return created;
    const dated = snapshotDate(right.id) - snapshotDate(left.id);
    if (dated !== 0) return dated;
    return left.id.length - right.id.length;
  })[0]?.id;
}

function choiceLabel(familyLabel: string, id: string) {
  if (id.startsWith("openai/gpt-")) {
    return id
      .slice("openai/".length)
      .replace(/-/g, " ")
      .replace(/\bgpt\b/i, "GPT")
      .replace(/\b([a-z])/g, (letter) => letter.toUpperCase());
  }
  const version = id.match(/(?:opus|sonnet)-(\d+(?:\.\d+)?)/i)?.[1];
  const dated = id.match(/[:\-](20\d{6})(?:$|:)/)?.[1];
  return [familyLabel, version, dated].filter(Boolean).join(" ");
}

/**
 * Exactly Opus, Sonnet, and GPT 5.
 * Each id is the newest matching chat model in the OpenRouter list.
 */
export function openRouterTextModelChoices(payload: unknown): OpenRouterTextModelChoice[] {
  const rows = Array.isArray((payload as { data?: unknown })?.data)
    ? (payload as { data: OpenRouterModelRow[] }).data
    : [];
  const available = rows.flatMap((row) => {
    const id = typeof row.id === "string" ? row.id.trim() : "";
    if (!id || !outputsText(row)) return [];
    return [{ id, created: createdAt(row), prompt: promptPrice(row) }];
  });
  return LLM_FAMILIES.map((family) => {
    const matches = available.filter((row) => family.matches(row.id));
    const plain = matches.filter((row) => !variantId(row.id));
    const id = newest(plain) ?? newest(matches) ?? family.fallback;
    return { id, label: choiceLabel(family.label, id) };
  });
}

/** Opus, Sonnet, and GPT 5, using the ids OpenRouter currently serves. */
export async function listOpenRouterTextModels(): Promise<OpenRouterTextModelChoice[]> {
  const fallback = TEXT_MODELS.map((model) => ({ id: model.id, label: model.name }));
  try {
    const apiKey = readTrimmedRuntimeEnv("OPENROUTER_API_KEY");
    const response = await fetch("https://openrouter.ai/api/v1/models", {
      headers: {
        ...getOpenRouterRequestHeaders(),
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      next: { revalidate: 3600 },
    });
    if (!response.ok) return fallback;
    return openRouterTextModelChoices(await response.json());
  } catch {
    return fallback;
  }
}
