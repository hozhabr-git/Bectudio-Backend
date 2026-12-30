import "server-only";

import OpenAI from "openai";
import { createBackendProviderFetch } from "@/lib/backend/provider-fetch";

import { resolveProviderApiKey } from "@/features/provider-settings/runtime";
import { readTrimmedRuntimeEnv } from "@/lib/env/runtime";
import { readLlmModel } from "@/lib/llm/config";
import type { TextModelId } from "@/lib/openrouter/models";


const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

// The OpenAI SDK defaults to a 600s timeout with 2 retries; under load a hung
// upstream would hold a serverless invocation (and its DB connection / usage
// reservation) open for up to ~30 minutes. Cap each request instead. Streaming
// chat inherits this generous ceiling; non-streaming hot paths (embeddings,
// agent runs) finish well under it. Per-call `{ timeout }` overrides still win
// (e.g. pdf-to-markdown uses a tighter 60s).
const OPENROUTER_REQUEST_TIMEOUT_MS = 120_000;
const OPENROUTER_MAX_RETRIES = 2;

export function getOpenRouterRequestHeaders(): Record<string, string> {
  const referer =
    readTrimmedRuntimeEnv("OPENROUTER_HTTP_REFERER") ||
    readTrimmedRuntimeEnv("NEXT_PUBLIC_APP_URL") ||
    readTrimmedRuntimeEnv("NEXT_PUBLIC_SITE_URL") ||
    readTrimmedRuntimeEnv("VERCEL_PROJECT_PRODUCTION_URL") ||
    "http://localhost:3000";

  return {
    "HTTP-Referer": referer.startsWith("http")
      ? referer
      : `https://${referer}`,
    "X-Title": readTrimmedRuntimeEnv("OPENROUTER_APP_TITLE") || "Bextudio",
  };
}

export function hasOpenRouterEnv(): boolean {
  return Boolean(readTrimmedRuntimeEnv("OPENROUTER_API_KEY"));
}

export function getOpenRouterModel(): TextModelId {
  return readLlmModel();
}

export async function getOpenRouterClient(brandId?: string): Promise<OpenAI> {
  const apiKey = await resolveProviderApiKey("OPENROUTER", brandId);
  return new OpenAI({ baseURL: OPENROUTER_BASE_URL, apiKey, fetch: createBackendProviderFetch(brandId),
    timeout: OPENROUTER_REQUEST_TIMEOUT_MS, maxRetries: OPENROUTER_MAX_RETRIES,
    defaultHeaders: getOpenRouterRequestHeaders() });
}
export async function getOpenRouterApiKeyForBrand(brandId: string): Promise<string> {
  return resolveProviderApiKey("OPENROUTER", brandId);
}
export async function getOpenRouterClientForBrand(brandId: string): Promise<OpenAI> {
  return getOpenRouterClient(brandId);
}
// Credentials are resolved on every execution; key and guest changes take effect immediately.
export function clearBrandClientCache(_brandId: string): void { void _brandId; }
