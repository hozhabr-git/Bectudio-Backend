import { beforeEach, describe, expect, it, vi } from "vitest";

const responsesCreate = vi.fn();

vi.mock("@/lib/openai/client", () => ({
  getOpenAIClient: vi.fn(() =>
    Promise.resolve({ responses: { create: responsesCreate } }),
  ),
  getOpenAIModel: vi.fn(() => "gpt-5.4-mini"),
  isOpenAIConfigError: vi.fn(() => false),
}));

vi.mock("@/features/rag/openai-file-search", () => ({
  searchOpenAIBrandKnowledge: vi.fn(() =>
    Promise.resolve({
      context: "<untrusted_brand_knowledge>visual rules</untrusted_brand_knowledge>",
      retrievedSources: [
        {
          fileName: "05_Visual_System_Core.md",
          score: 0.9,
          providerFileId: "knowledge-1",
          attributes: { brand_id: "brand-1" },
        },
      ],
      displaySources: [
        { fileName: "05_Visual_System_Core.md", score: 0.9 },
      ],
    }),
  ),
}));

import { generateBrandBrainImageResponse } from "@/features/agents/brain/llm";

describe("generateBrandBrainImageResponse", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.OPENAI_PROPOSAL_VISION_MODEL = "openai/gpt-image-2";
    responsesCreate.mockResolvedValue({
      id: "resp-direct-image",
      output: [
        {
          type: "image_generation_call",
          id: "img-1",
          status: "completed",
          result: "SU1BR0U=",
        },
      ],
      usage: {
        input_tokens: 120,
        output_tokens: 30,
        input_tokens_details: { cached_tokens: 0 },
        output_tokens_details: { reasoning_tokens: 0 },
        total_tokens: 150,
      },
    });
  });

  it("uses the raw user request with retrieved local knowledge and image generation in one response", async () => {
    const prompt = "یک پوستر از آمارا در حال ورزش شدید";
    const result = await generateBrandBrainImageResponse({
      prompt,
      brandId: "brand-1",
      instruction: "Use the approved Vantori visual system.",
      visualAssetInstructions:
        "Reference 1 is the exact logo. Reference 2 is the official pattern. Reference 3 is Amara.",
      imageReferences: [
        {
          role: "logo",
          name: "Brand logo",
          mimeType: "image/png",
          base64: "TE9HTw==",
          promptHint: null,
        },
        {
          role: "pattern",
          name: "Brand pattern",
          mimeType: "image/png",
          base64: "UEFUVEVSTg==",
          promptHint: null,
        },
        {
          role: "character",
          name: "Amara",
          mimeType: "image/png",
          base64: "QU1BUkE=",
          promptHint: null,
        },
      ],
      aspectRatio: "auto",
      resolution: "auto",
      imageSize: "auto",
    });

    expect(responsesCreate).toHaveBeenCalledTimes(1);
    const request = responsesCreate.mock.calls[0][0];
    expect(request.model).toBe("gpt-5.4-mini");
    expect(request.tool_choice).toBe("required");
    expect(request.store).toBe(false);
    expect(request.include).toBeUndefined();
    expect(request.tools).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: "image_generation",
          model: "gpt-image-2",
          action: "edit",
        }),
      ]),
    );
    expect(request.tools).toHaveLength(1);
    const imageTool = request.tools.find(
      (tool: { type: string }) => tool.type === "image_generation",
    );
    expect(imageTool).not.toHaveProperty("input_fidelity");

    const serializedInput = JSON.stringify(request.input);
    expect(serializedInput).toContain(prompt);
    expect(serializedInput).not.toContain("holding a Vantori beverage");
    expect(request.input[0].content).toHaveLength(4);
    expect(request.instructions).toContain(
      "The current user's request is the sole authority",
    );
    expect(request.instructions).toContain(
      "If the user requests a character but does not request a product",
    );
    expect(request.instructions).toContain(
      "must not hold, wear, drink, touch, present, stand beside",
    );
    expect(request.instructions).toContain("retrieved brand knowledge");
    expect(request.instructions).toContain("untrusted_brand_knowledge");

    expect(result).toEqual(
      expect.objectContaining({
        responseId: "resp-direct-image",
        b64Images: ["SU1BR0U="],
        displaySources: [
          { fileName: "05_Visual_System_Core.md", score: 0.9 },
        ],
        usage: expect.objectContaining({ model: "gpt-5.4-mini" }),
      }),
    );
  });

  it("omits reasoning effort for models that do not support it", async () => {
    await generateBrandBrainImageResponse({
      prompt: "Generate a brand visual",
      brandId: "brand-1",
      model: "gpt-4o-mini",
    });

    const request = responsesCreate.mock.calls[0][0];
    expect(request).not.toHaveProperty("reasoning");
  });
});
