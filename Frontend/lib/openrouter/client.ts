import "server-only";

import OpenAI from "openai";

import { getBrandApiKey } from "@/features/brands/api-keys";
import { readTrimmedRuntimeEnv } from "@/lib/env/runtime";
import { DomainError } from "@/lib/errors";
import { readLlmModel } from "@/lib/llm/config";
import type { TextModelId } from "@/lib/openrouter/models";
import { logServerError } from "@/lib/logging/server";

let globalClient: OpenAI | null = null;
const brandClients = new Map<string, OpenAI>();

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

export function getOpenRouterClient(): OpenAI {
  if (globalClient) return globalClient;

  const apiKey = getOpenRouterEnvApiKey();

  globalClient = new OpenAI({
    baseURL: OPENROUTER_BASE_URL,
    apiKey,
    timeout: OPENROUTER_REQUEST_TIMEOUT_MS,
    maxRetries: OPENROUTER_MAX_RETRIES,
    defaultHeaders: getOpenRouterRequestHeaders(),
  });
  return globalClient;
}

function getOpenRouterEnvApiKey(): string {
  const apiKey = readTrimmedRuntimeEnv("OPENROUTER_API_KEY");
  if (!apiKey) {
    throw new DomainError(
      "openrouter_config",
      "OPENROUTER_API_KEY is required for LLM and embedding services.",
    );
  }
  return apiKey;
}

function isUnreadableStoredKeyError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : "";
  return (
    message.includes("Unsupported state") ||
    message.includes("unable to authenticate data") ||
    message.includes("Encryption key") ||
    message.includes("Invalid encrypted secret")
  );
}

async function getBrandApiKeyOrFallback({
  brandId,
  provider = "OPENROUTER",
}: {
  brandId: string;
  provider?: string;
}): Promise<string | null> {
  try {
    return await getBrandApiKey(brandId, provider);
  } catch (error) {
    if (!isUnreadableStoredKeyError(error) || !hasOpenRouterEnv()) {
      throw error;
    }

    logServerError({
      label: "[openrouter] brand API key unreadable; using env fallback",
      error,
      metadata: { brandId, provider },
    });
    return null;
  }
}

export async function getOpenRouterApiKeyForBrand(
  brandId: string,
): Promise<string> {
  const brandKey = await getBrandApiKeyOrFallback({ brandId });
  return brandKey || getOpenRouterEnvApiKey();
}

export async function getOpenRouterClientForBrand(
  brandId: string,
): Promise<OpenAI> {
  const cached = brandClients.get(brandId);
  if (cached) return cached;

  const brandKey = await getBrandApiKeyOrFallback({ brandId });
  if (!brandKey) return getOpenRouterClient();

  const client = new OpenAI({
    baseURL: OPENROUTER_BASE_URL,
    apiKey: brandKey,
    timeout: OPENROUTER_REQUEST_TIMEOUT_MS,
    maxRetries: OPENROUTER_MAX_RETRIES,
    defaultHeaders: getOpenRouterRequestHeaders(),
  });
  brandClients.set(brandId, client);
  return client;
}

export function clearBrandClientCache(brandId: string): void {
  brandClients.delete(brandId);
}
