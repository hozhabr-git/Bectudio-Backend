import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import OpenAI from "openai";
import { createClient } from "@supabase/supabase-js";
import JSZip from "jszip";

function loadEnvFile(path) {
  let raw = "";
  try {
    raw = readFileSync(path, "utf8");
  } catch {
    return;
  }
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq);
    let value = trimmed.slice(eq + 1);
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnvFile(resolve(process.cwd(), ".env.local"));
loadEnvFile(resolve(process.cwd(), ".env"));

const CHUNK_CHARS = 1600;
const CHUNK_OVERLAP = 200;
const EMBEDDING_MODEL = "text-embedding-3-small";
const EMBEDDING_DIMENSIONS = 1536;
const PROVIDER = "OPENAI_FILE_SEARCH";
const BUCKET = "bextudio-files";

function requiredEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}

function chunkKnowledgeText(text) {
  const normalized = text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!normalized) return [];
  if (normalized.length <= CHUNK_CHARS) return [normalized];

  const chunks = [];
  let start = 0;
  while (start < normalized.length) {
    let end = Math.min(start + CHUNK_CHARS, normalized.length);
    if (end < normalized.length) {
      const paragraphBreak = normalized.lastIndexOf("\n\n", end);
      const lineBreak = normalized.lastIndexOf("\n", end);
      const breakAt =
        paragraphBreak > start + CHUNK_CHARS / 3
          ? paragraphBreak
          : lineBreak > start + CHUNK_CHARS / 3
            ? lineBreak
            : end;
      end = breakAt;
    }
    const chunk = normalized.slice(start, end).trim();
    if (chunk) chunks.push(chunk);
    if (end >= normalized.length) break;
    start = Math.max(end - CHUNK_OVERLAP, start + 1);
  }
  return chunks;
}

function stripXmlTags(xml) {
  return xml
    .replace(/<w:p[^>]*\/>/g, "\n")
    .replace(/<w:p[^>]*>/g, "\n")
    .replace(/<\/w:p>/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function extractText(buffer, mimeType) {
  const mime = mimeType ?? "";
  if (
    mime ===
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    const zip = await JSZip.loadAsync(buffer);
    const docXml = zip.file("word/document.xml");
    if (!docXml) throw new Error("DOCX file has no document.xml.");
    return stripXmlTags(await docXml.async("string"));
  }
  if (mime === "application/pdf") {
    const { PDFParse } = await import("pdf-parse");
    const parser = new PDFParse({ data: new Uint8Array(buffer) });
    const result = await parser.getText();
    return result.text.trim();
  }
  if (mime === "text/plain" || mime === "text/markdown" || mime === "text/csv") {
    return buffer.toString("utf8").trim();
  }
  throw new Error(`Unsupported file type: ${mime || "unknown"}`);
}

async function embedTexts(client, texts) {
  const embeddings = [];
  for (let index = 0; index < texts.length; index += 64) {
    const batch = texts.slice(index, index + 64);
    const response = await client.embeddings.create({
      model: EMBEDDING_MODEL,
      input: batch,
      dimensions: EMBEDDING_DIMENSIONS,
    });
    const ordered = [...response.data].sort((left, right) => left.index - right.index);
    embeddings.push(...ordered.map((item) => item.embedding));
  }
  return embeddings;
}

async function ensureKnowledgeBase(admin, brandId) {
  const storeId = `pgvector:${brandId}`;
  const now = new Date().toISOString();
  const { data: existing, error: existingError } = await admin
    .from("knowledge_bases")
    .select("id, status")
    .eq("brand_id", brandId)
    .eq("provider", PROVIDER)
    .maybeSingle();
  if (existingError) throw existingError;

  if (existing) {
    const { error } = await admin
      .from("knowledge_bases")
      .update({
        provider_vector_store_id: storeId,
        openai_vector_store_id: storeId,
        openai_vector_store_status: "local",
        updated_at: now,
      })
      .eq("id", existing.id);
    if (error) throw error;
    return existing.id;
  }

  const { data, error } = await admin
    .from("knowledge_bases")
    .insert({
      brand_id: brandId,
      provider: PROVIDER,
      provider_vector_store_id: storeId,
      status: "NOT_READY",
      openai_vector_store_id: storeId,
      openai_vector_store_status: "local",
      openai_vector_store_created_at: now,
      updated_at: now,
    })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

async function main() {
  const supabaseUrl = requiredEnv("NEXT_PUBLIC_SUPABASE_URL");
  const serviceRoleKey = requiredEnv("SUPABASE_SERVICE_ROLE_KEY");
  const openaiKey = requiredEnv("OPENAI_API_KEY");
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const openai = new OpenAI({ apiKey: openaiKey });

  const { data: files, error } = await admin
    .from("knowledge_files")
    .select(
      "id, brand_id, module_id, file_id, rag_status, files!inner(original_name, mime_type, storage_path, status)",
    )
    .in("rag_status", ["RAG_APPROVED", "SYNCING", "RAG_SYNCED", "SYNC_FAILED"])
    .eq("files.status", "RAG_APPROVED");
  if (error) throw error;

  const rows = files ?? [];
  console.log(`Indexing ${rows.length} Brand Brain files into local pgvector.`);

  const byBrand = new Map();
  let synced = 0;
  let failed = 0;
  let chunksWritten = 0;

  for (const row of rows) {
    const file = Array.isArray(row.files) ? row.files[0] : row.files;
    const name = file?.original_name ?? row.id;
    try {
      const downloaded = await admin.storage.from(BUCKET).download(file.storage_path);
      if (downloaded.error) throw downloaded.error;
      const buffer = Buffer.from(await downloaded.data.arrayBuffer());
      const text = await extractText(buffer, file.mime_type);
      const chunks = chunkKnowledgeText(text);
      if (chunks.length === 0) throw new Error("No extractable text.");
      const embeddings = await embedTexts(openai, chunks);
      const payload = chunks.map((chunkText, chunkIndex) => ({
        chunk_index: chunkIndex,
        chunk_text: chunkText,
        token_count: Math.max(1, Math.ceil(chunkText.length / 4)),
        embedding: embeddings[chunkIndex],
      }));
      const { data: count, error: rpcError } = await admin.rpc(
        "replace_knowledge_chunks",
        {
          p_knowledge_file_id: row.id,
          p_brand_id: row.brand_id,
          p_module_id: row.module_id,
          p_rows: payload,
        },
      );
      if (rpcError) throw rpcError;
      const now = new Date().toISOString();
      const { error: updateError } = await admin
        .from("knowledge_files")
        .update({
          rag_status: "RAG_SYNCED",
          provider_file_id: `pgvector:${row.id}`,
          openai_file_id: null,
          openai_vector_store_file_id: null,
          openai_sync_status: "RAG_SYNCED",
          openai_sync_error: null,
          synced_at: now,
          openai_synced_at: now,
        })
        .eq("id", row.id);
      if (updateError) throw updateError;
      synced += 1;
      chunksWritten += typeof count === "number" ? count : payload.length;
      byBrand.set(row.brand_id, true);
      console.log(`synced ${name} (${payload.length} chunks)`);
    } catch (cause) {
      failed += 1;
      const message =
        cause instanceof Error ? cause.message.slice(0, 500) : "Local pgvector sync failed.";
      await admin
        .from("knowledge_files")
        .update({
          rag_status: "SYNC_FAILED",
          openai_sync_status: "SYNC_FAILED",
          openai_sync_error: message,
        })
        .eq("id", row.id);
      console.error(`failed ${name}: ${message}`);
    }
  }

  for (const brandId of byBrand.keys()) {
    const knowledgeBaseId = await ensureKnowledgeBase(admin, brandId);
    const { count: syncedCount, error: countError } = await admin
      .from("knowledge_files")
      .select("id", { count: "exact", head: true })
      .eq("brand_id", brandId)
      .eq("rag_status", "RAG_SYNCED");
    if (countError) throw countError;
    const { count: failedCount, error: failedError } = await admin
      .from("knowledge_files")
      .select("id", { count: "exact", head: true })
      .eq("brand_id", brandId)
      .eq("rag_status", "SYNC_FAILED");
    if (failedError) throw failedError;
    const status = (failedCount ?? 0) > 0 ? "SYNC_FAILED" : "RAG_SYNCED";
    const { error: kbError } = await admin
      .from("knowledge_bases")
      .update({
        status,
        openai_vector_store_status: "local",
        updated_at: new Date().toISOString(),
      })
      .eq("id", knowledgeBaseId);
    if (kbError) throw kbError;
  }

  console.log(
    `Done. synced=${synced} failed=${failed} chunks=${chunksWritten}`,
  );
  if (failed > 0) process.exitCode = 1;
}

await main();
