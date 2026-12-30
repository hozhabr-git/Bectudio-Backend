import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(),
}));

vi.mock("@/lib/openai/client", () => ({
  getOpenAIClient: vi.fn(),
}));

vi.mock("@/features/documents/storage", () => ({
  downloadPrivateFile: vi.fn(),
}));

// Retrieval uses the shared OpenRouter embedding client; provider credential
// selection is covered by provider-execution.test.ts.
vi.mock("@/lib/openrouter/client", () => ({ getOpenRouterClientForBrand: async () => getOpenAIClient() }));

import {
  cleanupKnowledgeFileByFileId,
  getOrCreateOpenAIVectorStore,
  mergeVectorSearchRows,
  searchOpenAIBrandKnowledge,
  searchOpenAIBrandKnowledgeQueries,
} from "@/features/rag/openai-file-search";
import { getOpenAIClient } from "@/lib/openai/client";
import { createAdminClient } from "@/lib/supabase/admin";

const mockedCreateAdminClient = vi.mocked(createAdminClient);
const mockedGetOpenAIClient = vi.mocked(getOpenAIClient);

describe("OpenAI File Search cleanup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not send non-OpenAI provider ids to OpenAI cleanup", async () => {
    const selectBuilder = {
      select: vi.fn(() => selectBuilder),
      eq: vi.fn(() =>
        Promise.resolve({
          data: [
            {
              id: "knowledge-1",
              brand_id: "brand-1",
              file_id: "file-1",
              provider_file_id: "external:knowledge-1",
              openai_file_id: null,
              openai_vector_store_file_id: null,
            },
          ],
          error: null,
        }),
      ),
    };
    const updateBuilder = {
      update: vi.fn(() => updateBuilder),
      eq: vi.fn(() => Promise.resolve({ data: null, error: null })),
    };
    const from = vi
      .fn()
      .mockReturnValueOnce(selectBuilder)
      .mockReturnValueOnce(updateBuilder);
    const vectorStoreFileDelete = vi.fn();
    const fileDelete = vi.fn();

    mockedCreateAdminClient.mockReturnValue({ from } as never);
    mockedGetOpenAIClient.mockResolvedValue({
      vectorStores: { files: { delete: vectorStoreFileDelete } },
      files: { delete: fileDelete },
    } as never);

    await cleanupKnowledgeFileByFileId("file-1");

    expect(vectorStoreFileDelete).not.toHaveBeenCalled();
    expect(fileDelete).not.toHaveBeenCalled();
    expect(updateBuilder.update).toHaveBeenCalledWith(
      expect.objectContaining({
        provider_file_id: null,
        openai_file_id: null,
        openai_vector_store_file_id: null,
      }),
    );
  });

  it("replaces stale vector stores that belong to a previous OpenAI key project", async () => {
    const existingKnowledgeBaseBuilder = {
      select: vi.fn(() => existingKnowledgeBaseBuilder),
      eq: vi.fn(() => existingKnowledgeBaseBuilder),
      maybeSingle: vi.fn(() =>
        Promise.resolve({
          data: {
            id: "kb-1",
            brand_id: "brand-1",
            provider: "OPENAI_FILE_SEARCH",
            provider_vector_store_id: "vs_old",
            status: "RAG_SYNCED",
            openai_vector_store_id: "vs_old",
            openai_vector_store_status: "completed",
            openai_vector_store_created_at: "2026-01-01T00:00:00.000Z",
          },
          error: null,
        }),
      ),
    };
    const knowledgeBaseResetBuilder = {
      update: vi.fn(() => knowledgeBaseResetBuilder),
      eq: vi.fn(() => knowledgeBaseResetBuilder),
    };
    const knowledgeFilesResetBuilder = {
      update: vi.fn(() => knowledgeFilesResetBuilder),
      eq: vi.fn(() => knowledgeFilesResetBuilder),
      in: vi.fn(() => Promise.resolve({ data: null, error: null })),
    };
    const insertKnowledgeBaseBuilder = {
      upsert: vi.fn(() => insertKnowledgeBaseBuilder),
      select: vi.fn(() => insertKnowledgeBaseBuilder),
      single: vi.fn(() =>
        Promise.resolve({
          data: {
            id: "kb-1",
            brand_id: "brand-1",
            provider: "OPENAI_FILE_SEARCH",
            provider_vector_store_id: "vs_new",
            status: "NOT_READY",
            openai_vector_store_id: "vs_new",
            openai_vector_store_status: "completed",
            openai_vector_store_created_at: "2026-02-01T00:00:00.000Z",
          },
          error: null,
        }),
      ),
    };
    const from = vi
      .fn()
      .mockReturnValueOnce(existingKnowledgeBaseBuilder)
      .mockReturnValueOnce(knowledgeBaseResetBuilder)
      .mockReturnValueOnce(knowledgeFilesResetBuilder)
      .mockReturnValueOnce(insertKnowledgeBaseBuilder);
    const retrieve = vi.fn(() => {
      const error = new Error("Vector store vs_old not found.");
      (error as Error & { status: number }).status = 404;
      return Promise.reject(error);
    });
    const create = vi.fn(() =>
      Promise.resolve({
        id: "vs_new",
        status: "completed",
        created_at: 1767225600,
      }),
    );

    mockedCreateAdminClient.mockReturnValue({ from } as never);
    mockedGetOpenAIClient.mockResolvedValue({
      vectorStores: { retrieve, create },
    } as never);

    const result = await getOrCreateOpenAIVectorStore({
      brandId: "brand-1",
      brandName: "Helio",
    });

    expect(retrieve).toHaveBeenCalledWith("vs_old");
    expect(knowledgeBaseResetBuilder.update).toHaveBeenCalledWith(
      expect.objectContaining({
        provider_vector_store_id: null,
        status: "NOT_READY",
        openai_vector_store_id: null,
      }),
    );
    expect(knowledgeFilesResetBuilder.update).toHaveBeenCalledWith(
      expect.objectContaining({
        rag_status: "RAG_APPROVED",
        openai_file_id: null,
      }),
    );
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ name: "aiq-brand-brand-1" }),
    );
    expect(result.openai_vector_store_id).toBe("vs_new");
  });
});

function embeddingClient() {
  return {
    embeddings: {
      create: vi.fn(() =>
        Promise.resolve({
          data: [{ index: 0, embedding: Array(1536).fill(0.01) }],
        }),
      ),
    },
  };
}

describe("local pgvector Brand Brain retrieval", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("preserves catalog-agent module scope with chunk attributes", async () => {
    const rpc = vi.fn(() =>
      Promise.resolve({
        data: [
          {
            id: "chunk-1",
            knowledge_file_id: "knowledge-1",
            module_id: "module-1",
            chunk_text: "Approved brand strategy.",
            score: 0.92,
            file_name: "strategy.pdf",
          },
        ],
        error: null,
      }),
    );

    mockedCreateAdminClient.mockReturnValue({ rpc } as never);
    mockedGetOpenAIClient.mockResolvedValue(embeddingClient() as never);

    const result = await searchOpenAIBrandKnowledge({
      brandId: "brand-1",
      query: "positioning",
      topK: 5,
      moduleIds: ["module-1", "module-2"],
    });

    expect(rpc).toHaveBeenCalledWith(
      "match_knowledge_chunks",
      expect.objectContaining({
        match_brand_id: "brand-1",
        match_count: 5,
        match_module_ids: ["module-1", "module-2"],
      }),
    );
    expect(result.context).toContain("Approved brand strategy.");
    expect(result.retrievedSources).toEqual([
      expect.objectContaining({
        fileName: "strategy.pdf",
        providerFileId: "knowledge-1",
        score: 0.92,
      }),
    ]);
  });

  it("does not call OpenAI file search when local chunks are empty", async () => {
    const rpc = vi.fn(() => Promise.resolve({ data: [], error: null }));
    const search = vi.fn();

    mockedCreateAdminClient.mockReturnValue({ rpc } as never);
    mockedGetOpenAIClient.mockResolvedValue({
      ...embeddingClient(),
      vectorStores: { search },
    } as never);

    const result = await searchOpenAIBrandKnowledge({
      brandId: "brand-1",
      query: "positioning",
    });

    expect(search).not.toHaveBeenCalled();
    expect(result.context).toBe("");
    expect(result.retrievedSources).toEqual([]);
  });

  it("merges unique Brand Brain chunks from several feed queries", async () => {
    expect(
      mergeVectorSearchRows([
        [
          {
            chunkText: "Sofia is the brand character.",
            fileName: "characters.pdf",
            score: 0.8,
            providerFileId: "file_sofia",
            attributes: null,
          },
        ],
        [
          {
            chunkText: "Sofia is the brand character.",
            fileName: "characters.pdf",
            score: 0.8,
            providerFileId: "file_sofia",
            attributes: null,
          },
          {
            chunkText: "Palette #0B1F3A.",
            fileName: "identity.pdf",
            score: 0.95,
            providerFileId: "file_identity",
            attributes: null,
          },
        ],
      ]).map((row) => row.fileName),
    ).toEqual(["identity.pdf", "characters.pdf"]);

    const rpc = vi
      .fn()
      .mockResolvedValueOnce({
        data: [
          {
            knowledge_file_id: "file_sofia",
            module_id: null,
            chunk_text: "Sofia is the brand character.",
            score: 0.8,
            file_name: "characters.pdf",
          },
        ],
        error: null,
      })
      .mockResolvedValueOnce({
        data: [
          {
            knowledge_file_id: "file_identity",
            module_id: null,
            chunk_text: "Palette #0B1F3A.",
            score: 0.95,
            file_name: "identity.pdf",
          },
        ],
        error: null,
      });

    mockedCreateAdminClient.mockReturnValue({ rpc } as never);
    mockedGetOpenAIClient.mockResolvedValue(embeddingClient() as never);

    const result = await searchOpenAIBrandKnowledgeQueries({
      brandId: "brand-1",
      queries: ["sofia in a cafe", "sofia in a cafe\n\nbrand visual identity"],
    });

    expect(rpc).toHaveBeenCalledTimes(2);
    expect(result.context).toContain("Sofia is the brand character.");
    expect(result.context).toContain("Palette #0B1F3A.");
    expect(result.retrievedSources.map((source) => source.fileName)).toEqual([
      "identity.pdf",
      "characters.pdf",
    ]);
  });

  it("clips long Brand Brain chunks so skill rewrite stays inside the credit window", async () => {
    const rpc = vi.fn(() =>
      Promise.resolve({
        data: [
          {
            knowledge_file_id: "file_long",
            module_id: null,
            chunk_text: "Palette. ".repeat(400),
            score: 0.9,
            file_name: "guide.pdf",
          },
        ],
        error: null,
      }),
    );
    mockedCreateAdminClient.mockReturnValue({ rpc } as never);
    mockedGetOpenAIClient.mockResolvedValue(embeddingClient() as never);

    const result = await searchOpenAIBrandKnowledgeQueries({
      brandId: "brand-1",
      queries: ["palette"],
    });

    expect(result.context.length).toBeLessThan(2000);
    expect(result.context).toContain("Palette.");
  });
});
