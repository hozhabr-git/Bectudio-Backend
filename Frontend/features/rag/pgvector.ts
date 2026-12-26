import "server-only";

import { downloadPrivateFile } from "@/features/documents/storage";
import {
  chunkKnowledgeText,
  estimateTokenCount,
} from "@/features/rag/chunking";
import {
  embedKnowledgeQuery,
  embedKnowledgeTexts,
  toPgvectorLiteral,
} from "@/features/rag/embeddings";
import { BRAND_KNOWLEDGE_PROVIDER } from "@/features/rag/schema";
import { extractTextFromFile } from "@/features/review-content/text-extractor";
import type { RagApprovedSyncFile, VectorSearchRow } from "@/features/rag/types";
import { createAdminClient } from "@/lib/supabase/admin";

const knowledgeBaseColumns = [
  "id",
  "brand_id",
  "provider",
  "provider_vector_store_id",
  "status",
  "openai_vector_store_id",
  "openai_vector_store_status",
  "openai_vector_store_created_at",
].join(", ");

export type LocalKnowledgeBaseRow = {
  id: string;
  brand_id: string;
  provider: string;
  provider_vector_store_id: string | null;
  status: string | null;
  openai_vector_store_id: string | null;
  openai_vector_store_status: string | null;
  openai_vector_store_created_at: string | null;
};

export function localPgvectorStoreId(brandId: string) {
  return `pgvector:${brandId}`;
}

export function localPgvectorFileId(knowledgeFileId: string) {
  return `pgvector:${knowledgeFileId}`;
}

export async function getOrCreateLocalKnowledgeBase({
  brandId,
}: {
  brandId: string;
}): Promise<LocalKnowledgeBaseRow> {
  const admin = createAdminClient();
  const storeId = localPgvectorStoreId(brandId);
  const now = new Date().toISOString();
  const { data: existing, error: existingError } = await admin
    .from("knowledge_bases")
    .select(knowledgeBaseColumns)
    .eq("brand_id", brandId)
    .eq("provider", BRAND_KNOWLEDGE_PROVIDER)
    .maybeSingle();

  if (existingError) throw existingError;
  if (existing) {
    const row = existing as unknown as LocalKnowledgeBaseRow;
    const currentId =
      row.openai_vector_store_id ?? row.provider_vector_store_id;
    if (currentId === storeId) return row;

    const { data, error } = await admin
      .from("knowledge_bases")
      .update({
        provider_vector_store_id: storeId,
        openai_vector_store_id: storeId,
        openai_vector_store_status: "local",
        updated_at: now,
      })
      .eq("id", row.id)
      .select(knowledgeBaseColumns)
      .single();

    if (error) throw error;
    return data as unknown as LocalKnowledgeBaseRow;
  }

  const { data, error } = await admin
    .from("knowledge_bases")
    .insert({
      brand_id: brandId,
      provider: BRAND_KNOWLEDGE_PROVIDER,
      provider_vector_store_id: storeId,
      status: "NOT_READY",
      openai_vector_store_id: storeId,
      openai_vector_store_status: "local",
      openai_vector_store_created_at: now,
      updated_at: now,
    })
    .select(knowledgeBaseColumns)
    .single();

  if (error) throw error;
  return data as unknown as LocalKnowledgeBaseRow;
}

export async function indexKnowledgeFileIntoPgvector(file: RagApprovedSyncFile) {
  const blob = await downloadPrivateFile(file.storagePath);
  const buffer = Buffer.from(await blob.arrayBuffer());
  const text = (await extractTextFromFile(buffer, file.mimeType)).trim();

  if (!text) {
    throw new Error(`No extractable text in ${file.originalName}.`);
  }

  const chunks = chunkKnowledgeText(text);
  if (chunks.length === 0) {
    throw new Error(`No searchable chunks in ${file.originalName}.`);
  }

  const embeddings = await embedKnowledgeTexts(chunks, file.brandId);
  const rows = chunks.map((chunkText, chunkIndex) => ({
    chunk_index: chunkIndex,
    chunk_text: chunkText,
    token_count: estimateTokenCount(chunkText),
    embedding: embeddings[chunkIndex],
  }));

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("replace_knowledge_chunks", {
    p_knowledge_file_id: file.knowledgeFileId,
    p_brand_id: file.brandId,
    p_module_id: file.moduleId,
    p_rows: rows,
  });

  if (error) throw error;

  return {
    chunkCount: typeof data === "number" ? data : rows.length,
    providerFileId: localPgvectorFileId(file.knowledgeFileId),
  };
}

type MatchKnowledgeChunkRow = {
  id: string;
  knowledge_file_id: string | null;
  module_id: string | null;
  chunk_text: string;
  score: number | null;
  file_name: string | null;
};

export async function searchBrandKnowledgeRows({
  brandId,
  query,
  topK = 5,
  moduleIds,
}: {
  brandId: string;
  query: string;
  topK?: number;
  moduleIds?: string[];
}): Promise<VectorSearchRow[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const embedding = await embedKnowledgeQuery(trimmed, brandId);
  const scopedModuleIds = Array.from(
    new Set((moduleIds ?? []).map((id) => id.trim()).filter(Boolean)),
  );
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("match_knowledge_chunks", {
    query_embedding: toPgvectorLiteral(embedding),
    match_brand_id: brandId,
    match_count: Math.max(1, Math.min(20, topK)),
    match_module_ids: scopedModuleIds.length > 0 ? scopedModuleIds : null,
  });

  if (error) throw error;

  return ((data ?? []) as MatchKnowledgeChunkRow[]).flatMap((row) => {
    const chunkText = row.chunk_text?.trim();
    if (!chunkText) return [];
    return [
      {
        chunkText,
        fileName: row.file_name?.trim() || "Knowledge file",
        score:
          typeof row.score === "number" && Number.isFinite(row.score)
            ? row.score
            : 0,
        providerFileId: row.knowledge_file_id,
        attributes: row.module_id ? { module_id: row.module_id } : null,
      },
    ];
  });
}
