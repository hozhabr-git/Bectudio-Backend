import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import { readBackendUser } from "@/lib/backend/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { decryptSecret } from "@/lib/crypto/encrypt";
import { getGlobalProviderApiKey } from "@/features/brands/api-keys";
import { readTrimmedRuntimeEnv } from "@/lib/env/runtime";
import { DomainError } from "@/lib/errors";
import { getBrandGuestSetting } from "./store";
import { providers, isProviderId } from "./catalog";

const executionBrand = new AsyncLocalStorage<string>();
export function withExecutionBrand<T>(brandId: string, work: () => T): T { return executionBrand.run(brandId, work); }

// Explicit IDs come from authorized server workflows. Request-only callers
// resolve the authenticated tenant; missing context never means platform access.
export async function resolveExecutionBrandId(brandId?: string): Promise<string> {
  if (brandId) return brandId;
  const contextualBrand = executionBrand.getStore();
  if (contextualBrand) return contextualBrand;
  const user = await readBackendUser();
  if (user) {
    const access = await getBrandAccessSummaryForProfile(user.id);
    if (access.status === "ACTIVE_ACCESS" && access.brandId) return access.brandId;
  }
  throw new DomainError("provider_config", "Select an authorized brand before using AI.");
}

export async function requireGuestExecution(brandId?: string): Promise<void> {
  const id = await resolveExecutionBrandId(brandId);
  if (!await getBrandGuestSetting(id)) {
    throw new DomainError("provider_config", "This integration uses a platform account and is available only to guest brands. Use a provider with your brand’s own API key.");
  }
}

function platformEnvKey(provider: string): string {
  if (provider === "GOOGLE") return readTrimmedRuntimeEnv("GEMINI_API_KEY") || readTrimmedRuntimeEnv("GOOGLE_API_KEY");
  if (provider === "HIGGSFIELD") {
    const combined = readTrimmedRuntimeEnv("HF_CREDENTIALS") || readTrimmedRuntimeEnv("HF_KEY");
    if (combined) return combined;
    const id = readTrimmedRuntimeEnv("HF_API_KEY_ID"), secret = readTrimmedRuntimeEnv("HF_API_KEY_SECRET");
    return id && secret ? `${id}:${secret}` : "";
  }
  return readTrimmedRuntimeEnv(`${provider}_API_KEY`);
}

export async function resolveProviderApiKey(provider: string, brandId?: string): Promise<string> {
  const id = await resolveExecutionBrandId(brandId);
  const guest = await getBrandGuestSetting(id);
  const label = providers.find(p => p.id === provider)?.name ?? provider;
  if (guest) {
    const key = await getGlobalProviderApiKey(provider) || platformEnvKey(provider);
    if (!key) throw new DomainError("provider_config", `The platform ${label} key is not configured.`);
    return key;
  }
  if (isProviderId(provider)) {
    const { data: setting, error } = await createAdminClient().from("provider_settings").select("enabled").eq("provider", provider).maybeSingle();
    if (error) throw new DomainError("provider_config", "Could not verify the brand’s provider settings. Try again.");
    if (!setting?.enabled) throw new DomainError("provider_config", `${label} is disabled for brand API keys.`);
  }
  const { data, error } = await createAdminClient().from("brand_provider_credentials").select("encrypted_key").eq("brand_id", id).eq("provider", provider).maybeSingle();
  if (error) throw new DomainError("provider_config", "Could not read the brand’s API key. Try again.");
  if (!data?.encrypted_key) throw new DomainError("provider_config", `This brand needs its own ${label} API key. Add it in the brand’s API key settings.`);
  try {
    const key = decryptSecret(data.encrypted_key).trim();
    if (key) return key;
  } catch { /* Do not expose ciphertext, encryption details, or fall back. */ }
  throw new DomainError("provider_config", `This brand’s ${label} key cannot be read. Replace it in the brand’s API key settings.`);
}
