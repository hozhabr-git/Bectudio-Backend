import { describe, expect, it, vi, beforeEach } from "vitest";
vi.mock("@/features/brain-attachments/queries", () => ({ listBrainAttachments: async () => [] }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "session-token" }) }) }));
vi.mock("@/lib/backend/api", () => ({ ACCESS_COOKIE: "access", backendFetch: vi.fn() }));
vi.mock("@/features/rag/openai-file-search", () => ({ searchOpenAIBrandKnowledge: vi.fn() }));
vi.mock("@/features/agents/brain/queries", () => ({ getBrandBrainWorkspace: vi.fn() }));
vi.mock("@/features/agents/instructions/queries", () => ({ getBrandAgentInstruction: async () => "" }));
vi.mock("@/features/agents/brain/llm", () => ({
  getBrandBrainModel: () => "test-model",
  buildBrandBrainMessages: ({ prompt }: { prompt: string }) => [{ role: "user", content: prompt }],
}));
vi.mock("@/features/openrouter/usage", () => ({ reserveRunUsage: async () => ({ id: "reservation", brandId: "nazari", kind: "TEXT" }) }));
import { backendFetch } from "@/lib/backend/api";
import { searchOpenAIBrandKnowledge } from "@/features/rag/openai-file-search";
import { searchBrandBrainKnowledge } from "@/features/agents/brain/knowledge";
import { buildQuestionnaireKnowledge } from "@/features/agents/brain/questionnaire-context";
import { resolveBrandBrainReadiness } from "@/features/agents/brain/schema";
import { getBrandBrainWorkspace } from "@/features/agents/brain/queries";
import { prepareBrandBrainStream } from "@/features/agents/brain/services";
import type { UserProfile } from "@/features/auth/types";

const page = {
  session: { id: "draft", brandId: "nazari" },
  sections: [{ questions: [{ id: "color", questionText: "رنگ برند چیست؟" }, { id: "unknown", questionText: "صدا؟" }] }],
  answers: { color: "بنفش #542E91", unknown: "   ", orphan: "Old questionnaire answer" },
};
const readinessInput = {
  accessSummary: { status: "ACTIVE_ACCESS" as const, brandId: "nazari", membershipRole: "brand_owner" },
  hasAgent: true, knowledgeBaseId: null, knowledgeBaseStatus: null, providerVectorStoreId: null,
  syncedFileCount: 0, answeredQuestionCount: 1,
};
beforeEach(() => vi.clearAllMocks());
describe("questionnaire-backed Brand Brain", () => {
  it("prepares the actual streaming path with questionnaire context and no vector store", async () => {
    vi.mocked(getBrandBrainWorkspace).mockResolvedValue({
      access: { brandId: "nazari", brandName: "Nazari", membershipRole: "brand_owner", planName: null },
      agent: { id: "agent", key: "BRAND_INTEGRATOR_BRAIN", name: "Brain" },
      readiness: resolveBrandBrainReadiness(readinessInput),
    });
    vi.mocked(backendFetch).mockResolvedValue({ ok: true, status: 200, data: page, message: "" });
    const plan = await prepareBrandBrainStream({ profile: { id: "owner" } as UserProfile, prompt: "رنگ برند چیست؟", history: [] });
    expect(plan.vectorStoreId).toBeUndefined();
    expect(plan.knowledgeContext).toContain("#542E91");
    expect(plan.retrievedSources[0].attributes?.brandId).toBe("nazari");
    expect(searchOpenAIBrandKnowledge).not.toHaveBeenCalled();
  });
  it("opens for a backend owner with one draft answer and no RAG store", () => {
    expect(resolveBrandBrainReadiness(readinessInput).isReady).toBe(true);
    expect(resolveBrandBrainReadiness({ ...readinessInput, answeredQuestionCount: 0 }).isReady).toBe(false);
  });
  it("still enforces access, role and agent availability", () => {
    expect(resolveBrandBrainReadiness({ ...readinessInput, hasAgent: false }).isReady).toBe(false);
    expect(resolveBrandBrainReadiness({ ...readinessInput, accessSummary: { ...readinessInput.accessSummary, membershipRole: "brand_member" } }).isReady).toBe(false);
    expect(resolveBrandBrainReadiness({ ...readinessInput, accessSummary: { ...readinessInput.accessSummary, status: "NO_ACCESS" } }).isReady).toBe(false);
  });
  it("includes only current nonempty answers with source IDs and an untrusted-data boundary", () => {
    const result = buildQuestionnaireKnowledge(page, "nazari", "رنگ");
    expect(result.context).toContain("#542E91");
    expect(result.context).toContain("<untrusted_brand_knowledge>");
    expect(result.context).not.toContain("Old questionnaire answer");
    expect(result.retrievedSources).toHaveLength(1);
    expect(result.retrievedSources[0].attributes).toMatchObject({ brandId: "nazari", questionId: "color" });
    expect(() => buildQuestionnaireKnowledge(page, "another-brand", "رنگ")).toThrow("brand mismatch");
  });
  it("loads fresh saved answers without embeddings or admin sync", async () => {
    vi.mocked(backendFetch).mockResolvedValue({ ok: true, status: 200, data: page, message: "" });
    expect((await searchBrandBrainKnowledge({ brandId: "nazari", query: "رنگ" })).context).toContain("#542E91");
    vi.mocked(backendFetch).mockResolvedValue({ ok: true, status: 200, data: { ...page, answers: { color: "updated fact" } }, message: "" });
    expect((await searchBrandBrainKnowledge({ brandId: "nazari", query: "رنگ" })).context).toContain("updated fact");
    expect(searchOpenAIBrandKnowledge).not.toHaveBeenCalled();
    expect(backendFetch).toHaveBeenCalledWith("brands/nazari/intake/page", { token: "session-token" });
  });
  it("does not fall back to privileged retrieval after access is denied", async () => {
    vi.mocked(backendFetch).mockResolvedValue({ ok: false, status: 403, data: null, message: "Forbidden" });
    await expect(searchBrandBrainKnowledge({ brandId: "nazari", query: "brand" })).rejects.toThrow("Forbidden");
    expect(searchOpenAIBrandKnowledge).not.toHaveBeenCalled();
  });
});
