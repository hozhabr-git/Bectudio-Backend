import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/features/agents/brain/knowledge", () => ({
  searchBrandBrainKnowledge: vi.fn(),
}));
vi.mock("@/features/rag/openai-file-search", () => ({
  AGENT_BRAIN_FEED_TOP_K: 8,
  searchOpenAIBrandKnowledgeQueries: vi.fn(),
}));
import { searchBrandBrainKnowledge } from "@/features/agents/brain/knowledge";
import { searchOpenAIBrandKnowledgeQueries } from "@/features/rag/openai-file-search";
import { loadSkillBrainKnowledge } from "@/features/agents/runs/llm";
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(searchBrandBrainKnowledge).mockResolvedValue({
    context: "Current 95 answers + titled attachments",
    retrievedSources: [],
    displaySources: [],
  });
  vi.mocked(searchOpenAIBrandKnowledgeQueries).mockResolvedValue({
    context: "Scoped extra knowledge",
    retrievedSources: [],
    displaySources: [],
  });
});
describe("shared studio knowledge", () => {
  it("uses current answers and attachments for unscoped skills", async () => {
    expect(
      (await loadSkillBrainKnowledge({ brandId: "brand", prompt: "reference" }))
        .context,
    ).toContain("titled attachments");
    expect(searchOpenAIBrandKnowledgeQueries).not.toHaveBeenCalled();
  });
  it("retains the shared canvas when a skill also has a module scope", async () => {
    const result = await loadSkillBrainKnowledge({
      brandId: "brand",
      prompt: "reference",
      moduleIds: ["module"],
    });
    expect(result.context).toContain("Current 95 answers");
    expect(result.context).toContain("Scoped extra knowledge");
    expect(searchOpenAIBrandKnowledgeQueries).toHaveBeenCalledWith(
      expect.objectContaining({ brandId: "brand", moduleIds: ["module"] }),
    );
  });
  it("does not fall back to privileged retrieval when the shared brand context is denied", async () => {
    vi.mocked(searchBrandBrainKnowledge).mockRejectedValue(
      new Error("Forbidden"),
    );
    await expect(
      loadSkillBrainKnowledge({
        brandId: "other",
        prompt: "reference",
        moduleIds: ["module"],
      }),
    ).rejects.toThrow("Forbidden");
    expect(searchOpenAIBrandKnowledgeQueries).not.toHaveBeenCalled();
  });
});
