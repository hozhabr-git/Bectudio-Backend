import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import { readBackendUser } from "@/lib/backend/api";
import { internalRequest } from "@/lib/backend/internal";
import { DomainError } from "@/lib/errors";
import { getBrandGuestSetting } from "./store";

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

/** Returns an opaque brand routing marker, never a provider credential. */
export async function resolveProviderApiKey(provider: string, brandId?: string): Promise<string> {
  const id = await resolveExecutionBrandId(brandId);
  try { await internalRequest("provider/check", { provider, brandId: id }); }
  catch (error) { throw new DomainError("provider_config", error instanceof Error ? error.message : "Could not verify the brand’s provider settings."); }
  return `brand:${id}`;
}
