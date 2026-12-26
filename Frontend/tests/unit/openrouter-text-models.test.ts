import { describe, expect, it } from "vitest";

import { isTextModelId } from "@/lib/openrouter/models";
import { openRouterTextModelChoices } from "@/lib/openrouter/text-models";

describe("OpenRouter text models", () => {
  it("keeps the newest Opus, Sonnet, and GPT 5 from the OpenRouter list", () => {
    const choices = openRouterTextModelChoices({
      data: [
        {
          id: "anthropic/claude-sonnet-4.5",
          created: 1_759_161_676,
          name: "Anthropic: Claude Sonnet 4.5",
          pricing: { prompt: "0.000003" },
          architecture: { modality: "text->text", output_modalities: ["text"] },
        },
        {
          id: "anthropic/claude-sonnet-4.6",
          created: 1_771_342_990,
          name: "Anthropic: Claude Sonnet 4.6",
          pricing: { prompt: "0.000003" },
          architecture: { modality: "text->text", output_modalities: ["text"] },
        },
        {
          id: "anthropic/claude-sonnet-5.5-20260101",
          created: 1_767_229_600,
          name: "Anthropic: Claude Sonnet 5.5 snapshot",
          pricing: { prompt: "0.000002" },
          architecture: { modality: "text->text", output_modalities: ["text"] },
        },
        {
          id: "anthropic/claude-sonnet-5.5",
          created: 1_790_618_686,
          name: "Anthropic: Claude Sonnet 5.5",
          pricing: { prompt: "0.000002" },
          architecture: { modality: "text->text", output_modalities: ["text"] },
        },
        {
          id: "anthropic/claude-opus-4.5",
          created: 1_764_010_580,
          name: "Anthropic: Claude Opus 4.5",
          architecture: { output_modalities: ["text"] },
        },
        {
          id: "anthropic/claude-opus-5.5",
          created: 1_790_094_732,
          name: "Anthropic: Claude Opus 5.5",
          pricing: { prompt: "0.000004" },
          architecture: { output_modalities: ["text"] },
        },
        {
          id: "anthropic/claude-haiku-4.5",
          name: "Anthropic: Claude Haiku 4.5",
          architecture: { output_modalities: ["text"] },
        },
        {
          id: "openai/gpt-5.3-chat",
          created: 1_760_000_000,
          name: "OpenAI: GPT 5.3",
          pricing: { prompt: "0.00000175" },
          architecture: { output_modalities: ["text"] },
        },
        {
          id: "openai/gpt-5.6-luna",
          created: 1_783_590_864,
          name: "OpenAI: GPT-5.6 Luna",
          pricing: { prompt: "0.0000002" },
          architecture: { output_modalities: ["text"] },
        },
        {
          id: "openai/gpt-5.6-sol-pro",
          created: 1_783_590_854,
          name: "OpenAI: GPT-5.6 Sol Pro",
          pricing: { prompt: "0.00001" },
          architecture: { output_modalities: ["text"] },
        },
        {
          id: "openai/gpt-5.6-sol",
          created: 1_783_590_850,
          name: "OpenAI: GPT-5.6 Sol",
          pricing: { prompt: "0.000004" },
          architecture: { output_modalities: ["text"] },
        },
        {
          id: "openai/gpt-5.6-sol:batch",
          created: 1_783_590_867,
          name: "OpenAI: GPT-5.6 Sol batch",
          pricing: { prompt: "0.000002" },
          architecture: { output_modalities: ["text"] },
        },
        {
          id: "openai/gpt-4o",
          name: "OpenAI: GPT-4o",
          architecture: { output_modalities: ["text"] },
        },
        {
          id: "bytedance-seed/seedream-5-5",
          name: "Seedream",
          architecture: { modality: "text->image", output_modalities: ["image"] },
        },
      ],
    });

    expect(choices.map((choice) => choice.label)).toEqual([
      "Claude Opus 5.5",
      "Claude Sonnet 5.5",
      "GPT 5.6 Sol",
    ]);
    expect(choices.map((choice) => choice.id)).toEqual([
      "anthropic/claude-opus-5.5",
      "anthropic/claude-sonnet-5.5",
      "openai/gpt-5.6-sol",
    ]);
    expect(choices.every((choice) => isTextModelId(choice.id))).toBe(true);
  });

  it("uses a newer dated snapshot when that release is the latest", () => {
    const choices = openRouterTextModelChoices({
      data: [
        {
          id: "anthropic/claude-sonnet-5.5",
          created: 1_790_618_686,
          pricing: { prompt: "0.000002" },
          architecture: { output_modalities: ["text"] },
        },
        {
          id: "anthropic/claude-sonnet-5.5-20261125",
          created: 1_800_000_000,
          pricing: { prompt: "0.000002" },
          architecture: { output_modalities: ["text"] },
        },
      ],
    });

    expect(choices.find((choice) => choice.label.startsWith("Claude Sonnet"))).toEqual({
      id: "anthropic/claude-sonnet-5.5-20261125",
      label: "Claude Sonnet 5.5 20261125",
    });
  });
});
