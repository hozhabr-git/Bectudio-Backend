import "server-only";

import {
  getOpenRouterClient,
  getOpenRouterClientForBrand,
} from "@/lib/openrouter/client";

/** Same vectors as before, requested through OpenRouter rather than api.openai.com. */
export const BRAND_KNOWLEDGE_EMBEDDING_MODEL = "openai/text-embedding-3-small";
export const BRAND_KNOWLEDGE_EMBEDDING_DIMENSIONS = 1536;
const EMBEDDING_BATCH_SIZE = 64;

function assertEmbedding(value: number[]): number[] {
  if (value.length !== BRAND_KNOWLEDGE_EMBEDDING_DIMENSIONS) {
    throw new Error(
      `Expected ${BRAND_KNOWLEDGE_EMBEDDING_DIMENSIONS}-dimension embeddings.`,
    );
  }
  return value;
}

export async function embedKnowledgeTexts(
  texts: string[],
  brandId?: string,
): Promise<number[][]> {
  if (texts.length === 0) return [];

  const client = brandId
    ? await getOpenRouterClientForBrand(brandId)
    : await getOpenRouterClient();
  const embeddings: number[][] = [];

  for (let index = 0; index < texts.length; index += EMBEDDING_BATCH_SIZE) {
    const batch = texts.slice(index, index + EMBEDDING_BATCH_SIZE);
    const response = await client.embeddings.create({
      model: BRAND_KNOWLEDGE_EMBEDDING_MODEL,
      input: batch,
      dimensions: BRAND_KNOWLEDGE_EMBEDDING_DIMENSIONS,
    });
    const ordered = [...response.data].sort((left, right) => left.index - right.index);
    for (const item of ordered) {
      embeddings.push(assertEmbedding(item.embedding));
    }
  }

  if (embeddings.length !== texts.length) {
    throw new Error("Embedding provider returned fewer vectors than requested.");
  }

  return embeddings;
}

export async function embedKnowledgeQuery(
  query: string,
  brandId?: string,
): Promise<number[]> {
  const [embedding] = await embedKnowledgeTexts([query], brandId);
  return embedding;
}

export function toPgvectorLiteral(embedding: number[]): string {
  return `[${embedding.join(",")}]`;
}
