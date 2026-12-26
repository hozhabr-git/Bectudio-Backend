import { DomainError } from "@/lib/errors";

export const DEFAULT_OPENAI_TEXT_MODEL = "gpt-5.4-mini";

// Prices in cents per 1M tokens. Keep this conservative for budget reservations
// when OpenAI does not return billable cost directly.
const OPENAI_TEXT_PRICES: Record<
  string,
  { promptPerMillion: number; completionPerMillion: number }
> = {
  "gpt-4o-mini": { promptPerMillion: 15, completionPerMillion: 60 },
  "gpt-4o": { promptPerMillion: 250, completionPerMillion: 1000 },
  "gpt-4.1-mini": { promptPerMillion: 40, completionPerMillion: 160 },
  "gpt-4.1": { promptPerMillion: 200, completionPerMillion: 800 },
  "gpt-5.4-mini": { promptPerMillion: 75, completionPerMillion: 450 },
  "gpt-5.4": { promptPerMillion: 125, completionPerMillion: 1000 },
};

// GPT Image 2 standard pricing in cents per 1M tokens.
const GPT_IMAGE_2_PRICES = {
  textInputPerMillion: 500,
  imageInputPerMillion: 800,
  imageOutputPerMillion: 3000,
} as const;

// Responses API File Search is $2.50 per 1,000 calls = 0.25 cents/call.
const FILE_SEARCH_CALL_CENTS = 0.25;

export function coerceOpenAITextModel(value: unknown): string {
  const model = typeof value === "string" ? value.trim() : "";
  if (!model) {
    throw new DomainError("openai_config", "Set OPENAI_MODEL.");
  }
  return model;
}

export function computeOpenAITextCostCents({
  model,
  promptTokens,
  completionTokens,
}: {
  model: string;
  promptTokens: number;
  completionTokens: number;
}) {
  const price = OPENAI_TEXT_PRICES[model];
  if (!price) return 0;

  const promptCost = (promptTokens / 1_000_000) * price.promptPerMillion;
  const completionCost =
    (completionTokens / 1_000_000) * price.completionPerMillion;

  return Math.max(0, promptCost + completionCost);
}

export function computeOpenAIFileSearchCostCents(callCount: number): number {
  const safeCount = Number.isFinite(callCount) ? Math.max(0, callCount) : 0;
  return safeCount * FILE_SEARCH_CALL_CENTS;
}

export function computeOpenAIImageCostCents({
  textInputTokens,
  imageInputTokens,
  imageOutputTokens,
}: {
  textInputTokens: number;
  imageInputTokens: number;
  imageOutputTokens: number;
}): number {
  const safe = (value: number) =>
    Number.isFinite(value) ? Math.max(0, value) : 0;
  const textInputCost =
    (safe(textInputTokens) / 1_000_000) *
    GPT_IMAGE_2_PRICES.textInputPerMillion;
  const imageInputCost =
    (safe(imageInputTokens) / 1_000_000) *
    GPT_IMAGE_2_PRICES.imageInputPerMillion;
  const imageOutputCost =
    (safe(imageOutputTokens) / 1_000_000) *
    GPT_IMAGE_2_PRICES.imageOutputPerMillion;

  return textInputCost + imageInputCost + imageOutputCost;
}
