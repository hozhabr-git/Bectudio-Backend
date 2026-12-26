import { describe, expect, it } from "vitest";

import {
  openRouterImageReferenceLimit,
  openRouterImageRequestBody,
} from "@/lib/image/openrouter";
import {
  imageGeneratorLabel,
  isHiggsfieldImageModel,
  isOpenRouterImageModel,
  openRouterImageApiModel,
} from "@/lib/openrouter/models";
import { imageModelChoices as pickerChoices } from "@/features/agents/runs/model-choices";

describe("GPT Image 2.6 OpenRouter API", () => {
  it("routes gpt_image_2_6 through OpenRouter, not Higgsfield", () => {
    expect(isOpenRouterImageModel("gpt_image_2_6")).toBe(true);
    expect(isHiggsfieldImageModel("gpt_image_2_6")).toBe(false);
    expect(openRouterImageApiModel("gpt_image_2_6")).toBe(
      "openai/gpt-image-2.6-sunburst",
    );
    expect(imageGeneratorLabel("gpt_image_2_6")).toBe("OpenRouter GPT Image 2.6");
    expect(pickerChoices().map((choice) => choice.label)).toEqual([
      "OpenRouter · Seedream 5.5",
      "OpenRouter · GPT Image 2.6",
    ]);
  });

  it("builds the OpenRouter Image API body with quality and references", () => {
    expect(openRouterImageReferenceLimit("gpt_image_2_6")).toBe(16);
    expect(
      openRouterImageRequestBody({
        model: "gpt_image_2_6",
        prompt: "colorize the scene",
        aspectRatio: "9:16",
        quality: "high",
        inputReferences: [
          { mimeType: "image/png", base64: "abc" },
          { mimeType: "image/jpeg", base64: "  " },
        ],
      }),
    ).toEqual({
      model: "openai/gpt-image-2.6-sunburst",
      prompt: "colorize the scene",
      response_format: "b64_json",
      output_format: "png",
      n: 1,
      aspect_ratio: "9:16",
      quality: "high",
      input_references: [
        {
          type: "image_url",
          image_url: { url: "data:image/png;base64,abc" },
        },
      ],
    });
  });
});
