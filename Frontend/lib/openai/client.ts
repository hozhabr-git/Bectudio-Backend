import "server-only";

import OpenAI from "openai";

import {
  getGlobalProviderApiKey,
  hasGlobalProviderApiKey,
  OPENAI_PROVIDER,
} from "@/features/brands/api-keys";
import { readTrimmedRuntimeEnv, requireRuntimeEnv } from "@/lib/env/runtime";
import { DomainError, isDomainErrorWithCode } from "@/lib/errors";
import { coerceOpenAITextModel } from "@/lib/openai/models";
import { installPublicDnsDispatcher, publicDnsFetch } from "@/lib/net/public-dns";

const CODE = "openai_config";
const OPENAI_REQUEST_TIMEOUT_MS = 120_000;
const OPENAI_MAX_RETRIES = 2;

let client: OpenAI | null = null;
let clientKeyFingerprint: string | null = null;

export function isOpenAIConfigError(error: unknown): error is DomainError {
  return isDomainErrorWithCode(error, CODE);
}

export function hasOpenAIEnv(): boolean {
  return Boolean(readTrimmedRuntimeEnv("OPENAI_API_KEY"));
}

export async function hasStoredOpenAIKey(): Promise<boolean> {
  return hasGlobalProviderApiKey(OPENAI_PROVIDER);
}

export async function hasOpenAIKey(): Promise<boolean> {
  return (await hasStoredOpenAIKey()) || hasOpenAIEnv();
}

export function getOpenAIModel(): string {
  return coerceOpenAITextModel(requireRuntimeEnv(["OPENAI_MODEL"], "OPENAI_MODEL"));
}

/** Model used while reading/following VIP and catalog skills in chat. */
export function getOpenAISkillModel(): string {
  const fromEnv = process.env.OPENAI_SKILL_MODEL?.trim();
  if (fromEnv) return coerceOpenAITextModel(fromEnv);
  return getOpenAIModel();
}

export function shouldStoreOpenAIResponses(): boolean {
  return readTrimmedRuntimeEnv("OPENAI_RESPONSE_STORE").toLowerCase() === "true";
}

function fingerprintSecret(secret: string): string {
  return `${secret.length}:${secret.slice(0, 7)}:${secret.slice(-4)}`;
}

async function resolveOpenAIApiKey(): Promise<string> {
  const storedKey = await getGlobalProviderApiKey(OPENAI_PROVIDER);
  if (storedKey) return storedKey;

  const apiKey = readTrimmedRuntimeEnv("OPENAI_API_KEY");
  if (!apiKey) {
    throw new DomainError(
      CODE,
      "OpenAI API key is required to embed Brand Brain files into local pgvector.",
    );
  }
  return apiKey;
}

export async function getOpenAIClient(): Promise<OpenAI> {
  const apiKey = await resolveOpenAIApiKey();
  const fingerprint = fingerprintSecret(apiKey);
  if (client && clientKeyFingerprint === fingerprint) return client;

  installPublicDnsDispatcher();
  const baseURL = readTrimmedRuntimeEnv("OPENAI_BASE_URL") || undefined;
  client = new OpenAI({
    apiKey,
    fetch: publicDnsFetch,
    timeout: OPENAI_REQUEST_TIMEOUT_MS,
    maxRetries: OPENAI_MAX_RETRIES,
    ...(baseURL ? { baseURL } : {}),
  });
  clientKeyFingerprint = fingerprint;

  return client;
}

export function clearOpenAIClientCache(): void {
  client = null;
  clientKeyFingerprint = null;
}
