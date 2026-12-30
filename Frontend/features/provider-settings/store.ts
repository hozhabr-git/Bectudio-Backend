import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { encryptSecret } from "@/lib/crypto/encrypt";
import { logAudit } from "@/lib/audit/logAudit";
import { providers, type ProviderId, type ProviderSetting, type BrandProviderSetting } from "./catalog";

export async function getBrandGuestSetting(brandId: string): Promise<boolean> {
  const { data, error } = await createAdminClient().from("brand_provider_preferences").select("is_guest").eq("brand_id", brandId).maybeSingle();
  if (error) throw error;
  return data?.is_guest === true;
}

export async function setBrandGuestSetting(brandId: string, isGuest: boolean, actorId: string) {
  const { error } = await createAdminClient().from("brand_provider_preferences").upsert({ brand_id: brandId, is_guest: isGuest, updated_by: actorId, updated_at: new Date().toISOString() }, { onConflict: "brand_id" });
  if (error) throw error;
  await logAudit({ actorUserId: actorId, brandId, action: "admin_override_used", entityType: "brand_provider_preferences", after: { isGuest } });
}

export async function listProviderSettings(): Promise<ProviderSetting[]> {
  const { data, error } = await createAdminClient().from("provider_settings").select("provider,enabled");
  if (error) throw error;
  const settings = new Map((data ?? []).map(row => [row.provider, row.enabled === true]));
  return providers.map(provider => ({ ...provider, enabled: settings.get(provider.id) === true }));
}
export async function listBrandProviderSettings(brandId: string): Promise<BrandProviderSetting[]> {
  const [settings, result] = await Promise.all([
    listProviderSettings(),
    createAdminClient().from("brand_provider_credentials").select("provider,updated_at").eq("brand_id", brandId),
  ]);
  if (result.error) throw result.error;
  return settings.map(provider => {
    const row = result.data?.find(row => row.provider === provider.id);
    return { ...provider, configured: Boolean(row), updatedAt: row?.updated_at ?? null };
  });
}
export async function setProviderEnabled(provider: ProviderId, enabled: boolean, actorId: string) {
  const { error } = await createAdminClient().from("provider_settings").upsert({ provider, enabled, updated_by: actorId, updated_at: new Date().toISOString() }, { onConflict: "provider" });
  if (error) throw error;
  await logAudit({ actorUserId: actorId, action: "admin_override_used", entityType: "provider_settings", after: { provider, enabled } });
}
export async function removeBrandProviderKey(brandId: string, provider: ProviderId, actorId: string) {
  const { error } = await createAdminClient().from("brand_provider_credentials").delete().eq("brand_id", brandId).eq("provider", provider);
  if (error) throw error;
  await logAudit({ actorUserId: actorId, brandId, action: "admin_override_used", entityType: "brand_provider_credential", after: { provider, action: "delete" } });
}

// Brand-owned credentials used by non-guest AI executions.
export async function saveBrandProviderKey(brandId: string, provider: ProviderId, apiKey: string, actorId: string) {
  const encrypted = encryptSecret(apiKey);
  const { error } = await createAdminClient().from("brand_provider_credentials").upsert({ brand_id: brandId, provider, encrypted_key: encrypted, updated_by: actorId, updated_at: new Date().toISOString() }, { onConflict: "brand_id,provider" });
  if (error) throw error;
  await logAudit({ actorUserId: actorId, brandId, action: "admin_override_used", entityType: "brand_provider_credential", after: { provider, action: "set" } });
}
