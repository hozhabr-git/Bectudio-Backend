import { beforeEach, describe, expect, it, vi } from "vitest";

const { create } = vi.hoisted(() => ({ create: vi.fn() }));

vi.mock("@/lib/openai/client", () => ({
  getOpenAIClientForCampaign: vi.fn(async () => ({ responses: { create } })),
}));

import {
  runCreativeBrainstormer,
  runCreativeEvaluator,
} from "@/features/campaign-studio/creative-ideation/agents";

const context = {
  campaignId: "11111111-1111-4111-8111-111111111111",
  campaignName: "Launch",
  brandName: "Client Brand",
  languageCode: "fa",
  sectionKey: "BIG_IDEA" as const,
  currentText: "Current text",
  draftContext: "Creative Platform: draft",
  userRequest: "Give one precise suggestion",
  campaignVectorStoreId: "vs_campaign",
  ruleContext: {
    version: "creative-foundation-v1",
    content: "Use only applicable upstream rules and report actual violations.",
    contentHash: "rule-hash",
  },
};

const brainstormResponse = (id: string, suggestion: string) => ({
  id,
  output_text: JSON.stringify({ suggestion, evidence_status: "SUFFICIENT" }),
  output: [],
});

beforeEach(() => {
  create.mockReset();
  delete process.env.OPENAI_CREATIVE_MODEL;
  process.env.OPENAI_CREATIVE_BRAINSTORM_MODEL = "gpt-5.4-mini";
  delete process.env.OPENAI_CREATIVE_BRAINSTORM_VERBOSITY;
  process.env.OPENAI_CREATIVE_EVALUATOR_MODEL = "gpt-5.4-mini";
  delete process.env.OPENAI_CREATIVE_EVALUATOR_VERBOSITY;
  delete process.env.OPENAI_CREATIVE_BIG_IDEA_BRAINSTORMER_MAX_OUTPUT_TOKENS;
  delete process.env.OPENAI_CREATIVE_BIG_IDEA_EVALUATOR_MAX_OUTPUT_TOKENS;
  delete process.env.OPENAI_CREATIVE_FULL_BRIEF_EVALUATOR_MAX_OUTPUT_TOKENS;
  process.env.OPENAI_CREATIVE_BRAINSTORMER_PROMPT_ID = "pmpt_brainstorm";
  process.env.OPENAI_CREATIVE_BRAINSTORMER_PROMPT_VERSION = "1";
  process.env.OPENAI_CREATIVE_BRAINSTORM_RULES_VECTOR_STORE_ID = "vs_do_dont";
  process.env.OPENAI_CREATIVE_EVALUATOR_RULES_VECTOR_STORE_ID = "vs_rubric";
});

describe("Creative Ideation OpenAI contracts", () => {
  it("returns field-ready Brainstormer text and searches Campaign + Do/Don't stores", async () => {
    create.mockResolvedValue(brainstormResponse("resp_1", "Final suggestion"));

    const result = await runCreativeBrainstormer({
      ...context,
      userRequest: "یک پیشنهاد دقیق بده",
      currentText: "متن فعلی برند",
      draftContext: "پیشنهاد خلاق برند",
    });

    expect(result.suggestion).toBe("Final suggestion");
    const request = create.mock.calls[0][0];
    expect(request.prompt.id).toBe("pmpt_brainstorm");
    expect(request.tools[0].vector_store_ids).toEqual(["vs_campaign", "vs_do_dont"]);
    expect(request.tool_choice).toEqual({ type: "file_search" });
    expect(request.text.format).toMatchObject({ type: "json_schema", strict: true });
    expect(request.instructions).toContain("deep working knowledge");
    expect(request.instructions).toContain("Iranian consumer behavior");
    expect(request.instructions).toContain("originally written in Persian, not translated");
    expect(request.instructions).toContain("Do not infer verbal tone from visual mood alone");
    expect(request.store).toBe(true);
    expect(request.model).toBe("gpt-5.4-mini");
    expect(request.text.verbosity).toBe("low");
    expect(request.reasoning).toEqual({ effort: "low" });
    expect(request.max_output_tokens).toBe(1200);
    expect(request.instructions).toContain("between 45 and 120 natural Persian words");
  });

  it("requires the brainstorm model from env", async () => {
    delete process.env.OPENAI_CREATIVE_BRAINSTORM_MODEL;

    await expect(runCreativeBrainstormer(context)).rejects.toMatchObject({
      code: "provider_config",
    });
    expect(create).not.toHaveBeenCalled();
  });

  it("fails closed when the dedicated stage rules store is absent", async () => {
    delete process.env.OPENAI_CREATIVE_BRAINSTORM_RULES_VECTOR_STORE_ID;
    delete process.env.OPENAI_CREATIVE_EVALUATOR_RULES_VECTOR_STORE_ID;
    create.mockResolvedValue(brainstormResponse("resp_campaign_only", "Field-ready text"));

    await expect(runCreativeBrainstormer(context)).rejects.toMatchObject({
      code: "CAMPAIGN_AGENT_KNOWLEDGE_UNAVAILABLE",
    });
    expect(create).not.toHaveBeenCalled();
  });

  it("coerces gpt-4o-mini to its supported medium verbosity", async () => {
    process.env.OPENAI_CREATIVE_BRAINSTORM_MODEL = "gpt-4o-mini";
    process.env.OPENAI_CREATIVE_BRAINSTORM_VERBOSITY = "low";
    create.mockResolvedValue(brainstormResponse("resp_legacy", "Field-ready text"));

    await runCreativeBrainstormer(context);

    const request = create.mock.calls[0][0];
    expect(request.model).toBe("gpt-4o-mini");
    expect(request.text.verbosity).toBe("medium");
    expect(request).not.toHaveProperty("reasoning");
  });

  it("sends Campaign and combined Evaluator Rules stores with structured review criteria", async () => {
    create.mockResolvedValue({
      id: "resp_2",
      output_text: JSON.stringify({
        evaluations: [{
          section_key: "BIG_IDEA",
          status: "NEEDS_ATTENTION",
          explanation: "The benefit needs to be clearer.",
          violated_criteria: ["Clear Campaign benefit"],
          evidence_source: "04_NIVORA_CAMPAIGN_STRATEGY.pdf",
          confidence: 0.8,
        }],
      }),
      output: [],
    });

    const result = await runCreativeEvaluator({ ...context, sectionKey: null });

    expect("evaluations" in result && result.evaluations[0].violated_criteria).toEqual(["Clear Campaign benefit"]);
    const request = create.mock.calls[0][0];
    expect(request.text.format.schema.properties.evaluations.type).toBe("array");
    expect(request.text.format.schema.properties.evaluations.items.required).toEqual(expect.arrayContaining([
      "violated_criteria",
      "evidence_source",
    ]));
    expect(request.tools[0].vector_store_ids).toEqual(["vs_campaign", "vs_rubric"]);
    expect(request.model).toBe("gpt-5.4-mini");
    expect(request.text.verbosity).toBe("low");
    expect(request.reasoning).toEqual({ effort: "low" });
    expect(request.max_output_tokens).toBe(4000);
  });

  it("never carries Campaign A's store into Campaign B retrieval", async () => {
    create
      .mockResolvedValueOnce(brainstormResponse("resp_campaign_a", "Campaign A"))
      .mockResolvedValueOnce(brainstormResponse("resp_campaign_b", "Campaign B"));

    await runCreativeBrainstormer({ ...context, campaignId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", campaignVectorStoreId: "vs_campaign_a" });
    await runCreativeBrainstormer({ ...context, campaignId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", campaignVectorStoreId: "vs_campaign_b" });

    expect(create.mock.calls[0][0].tools[0].vector_store_ids).toEqual(["vs_campaign_a", "vs_do_dont"]);
    expect(create.mock.calls[1][0].tools[0].vector_store_ids).toEqual(["vs_campaign_b", "vs_do_dont"]);
    expect(create.mock.calls[1][0].tools[0].vector_store_ids).not.toContain("vs_campaign_a");
  });

  it("retries one incomplete section response with a larger token ceiling", async () => {
    create
      .mockResolvedValueOnce({
        id: "resp_incomplete",
        status: "incomplete",
        incomplete_details: { reason: "max_output_tokens" },
        output_text: "",
        output: [],
      })
      .mockResolvedValueOnce(brainstormResponse("resp_recovered", "Recovered suggestion"));

    const result = await runCreativeBrainstormer(context);

    expect(result.suggestion).toBe("Recovered suggestion");
    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[0][0].max_output_tokens).toBe(1200);
    expect(create.mock.calls[1][0].max_output_tokens).toBe(1800);
    expect(create.mock.calls[1][0].metadata.response_attempt).toBe("2");
    expect(create.mock.calls[1][0].instructions).toContain("recovery attempt");
  });

  it("honors a valid per-section output-token override", async () => {
    process.env.OPENAI_CREATIVE_BIG_IDEA_EVALUATOR_MAX_OUTPUT_TOKENS = "2100";
    create.mockResolvedValue({
      id: "resp_override",
      output_text: JSON.stringify({
        status: "ALIGNED",
        explanation: "هم‌راستا است.",
        violated_criteria: [],
        evidence_source: "strategy.pdf",
        confidence: 0.9,
      }),
      output: [],
    });

    await runCreativeEvaluator(context);

    expect(create.mock.calls[0][0].max_output_tokens).toBe(2100);
  });

  it("reports a refusal separately without retrying it as invalid JSON", async () => {
    create.mockResolvedValue({
      id: "resp_refusal",
      status: "completed",
      output_text: "",
      output: [{
        type: "message",
        content: [{ type: "refusal", refusal: "Cannot comply" }],
      }],
    });

    await expect(runCreativeEvaluator(context)).rejects.toThrow(
      "این درخواست توسط مدل قابل پردازش نبود",
    );
    expect(create).toHaveBeenCalledTimes(1);
  });
});
