import "server-only";

import OpenAI from "openai";
import { createAdminClient } from "@/lib/supabase/admin";

import { resolveProviderApiKey } from "@/features/provider-settings/runtime";
import { readTrimmedRuntimeEnv, requireRuntimeEnv } from "@/lib/env/runtime";
import { DomainError, isDomainErrorWithCode } from "@/lib/errors";
import { coerceOpenAITextModel } from "@/lib/openai/models";
import { installPublicDnsDispatcher, publicDnsFetch } from "@/lib/net/public-dns";

const CODE = "openai_config";
const OPENAI_REQUEST_TIMEOUT_MS = 120_000;
const OPENAI_MAX_RETRIES = 2;


export function isOpenAIConfigError(error: unknown): error is DomainError {
  return isDomainErrorWithCode(error, CODE) || isDomainErrorWithCode(error, "provider_config");
}

export function hasOpenAIEnv(): boolean {
  return Boolean(readTrimmedRuntimeEnv("OPENAI_API_KEY"));
}

export async function hasStoredOpenAIKey(brandId?: string): Promise<boolean> {
  return hasOpenAIKey(brandId);
}
export async function hasOpenAIKey(brandId?: string): Promise<boolean> {
  try { await resolveProviderApiKey("OPENAI", brandId); return true; } catch { return false; }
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

export async function getOpenAIClient(brandId?: string): Promise<OpenAI> {
  const apiKey = await resolveProviderApiKey("OPENAI", brandId);
  installPublicDnsDispatcher();
  const baseURL = readTrimmedRuntimeEnv("OPENAI_BASE_URL") || undefined;
  return new OpenAI({ apiKey, fetch: publicDnsFetch,
    timeout: OPENAI_REQUEST_TIMEOUT_MS, maxRetries: OPENAI_MAX_RETRIES,
    ...(baseURL ? { baseURL } : {}) });
}
export function clearOpenAIClientCache(): void { /* No cross-request credential cache. */ }

export async function getOpenAIClientForCampaign(campaignId: string): Promise<OpenAI> {
  const { data, error } = await createAdminClient().from("campaign_pilots").select("brand_id").eq("id", campaignId).single();
  if (error || !data?.brand_id) throw new DomainError("provider_config", "Could not resolve the campaign’s brand.");
  return getOpenAIClient(data.brand_id);
}
