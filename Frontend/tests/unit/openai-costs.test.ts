import { describe, expect, it } from "vitest";

import {
  computeOpenAIFileSearchCostCents,
  computeOpenAIImageCostCents,
  computeOpenAITextCostCents,
  DEFAULT_OPENAI_TEXT_MODEL,
} from "@/lib/openai/models";

describe("OpenAI measured cost helpers", () => {
  it("prices text tokens in cents", () => {
    expect(
      computeOpenAITextCostCents({
        model: "gpt-4o-mini",
        promptTokens: 1_000_000,
        completionTokens: 1_000_000,
      }),
    ).toBe(75);
  });

  it("uses and prices GPT-5.4 mini as the lightweight OpenAI default", () => {
    expect(DEFAULT_OPENAI_TEXT_MODEL).toBe("gpt-5.4-mini");
    expect(
      computeOpenAITextCostCents({
        model: "gpt-5.4-mini",
        promptTokens: 1_000_000,
        completionTokens: 1_000_000,
      }),
    ).toBe(525);
  });

  it("adds Responses API file search calls", () => {
    expect(computeOpenAIFileSearchCostCents(4)).toBe(1);
  });

  it("prices GPT Image 2 from measured modality tokens", () => {
    expect(
      computeOpenAIImageCostCents({
        textInputTokens: 1_000_000,
        imageInputTokens: 1_000_000,
        imageOutputTokens: 1_000_000,
      }),
    ).toBe(4300);
  });
});
