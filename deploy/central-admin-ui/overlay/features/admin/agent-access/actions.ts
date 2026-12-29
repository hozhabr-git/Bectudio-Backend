"use server";

import { centralStudioFetch, liveStudioBrands } from "./central-backend";
import { revalidatePath } from "next/cache";

import { requirePlatformOwner } from "@/features/auth/queries";
import { logAudit } from "@/lib/audit/logAudit";
import { createAdminClient } from "@/lib/supabase/admin";

const ADMIN_PATH = "/admin/agent-access";

function readString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function readBoolean(formData: FormData, key: string): boolean | null {
  const value = formData.get(key);
  if (value === "true") return true;
  if (value === "false") return false;
  return null;
}

export async function setUserAgentAccessAction(formData: FormData) {
  const { profile } = await requirePlatformOwner(ADMIN_PATH);

  const brandId = readString(formData, "brand_id");
  const userId = readString(formData, "user_id");
  const agentId = readString(formData, "agent_id");
  const agentKey = readString(formData, "agent_key");
  const isEnabled = readBoolean(formData, "is_enabled");

  if (!brandId || !userId || !agentId || !agentKey || isEnabled === null) {
    return;
  }

  const liveBrands = await liveStudioBrands();
  if (liveBrands.some(brand => brand.id === brandId)) {
    await centralStudioFetch(`brands/${brandId}/members`, { userId, agentId, agentKey, isEnabled });
    revalidatePath(ADMIN_PATH);
    return;
  }

  const admin = createAdminClient();
  const { data: membership, error: membershipError } = await admin
    .from("brand_memberships")
    .select("id")
    .eq("brand_id", brandId)
    .eq("user_id", userId)
    .eq("status", "ACTIVE")
    .maybeSingle();

  if (membershipError || !membership) {
    return;
  }

  const { data: agent, error: agentError } = await admin
    .from("agents")
    .select("id")
    .eq("id", agentId)
    .eq("key", agentKey)
    .eq("is_active", true)
    .maybeSingle();

  if (agentError || !agent) {
    return;
  }

  const { data: previous, error: previousError } = await admin
    .from("user_agent_overrides")
    .select("is_enabled")
    .eq("brand_id", brandId)
    .eq("user_id", userId)
    .eq("agent_id", agentId)
    .maybeSingle();

  if (previousError) {
    return;
  }

  const { error: upsertError } = await admin
    .from("user_agent_overrides")
    .upsert(
      {
        brand_id: brandId,
        user_id: userId,
        agent_id: agentId,
        is_enabled: isEnabled,
        updated_by: profile.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "brand_id,user_id,agent_id" },
    );

  if (upsertError) {
    return;
  }

  await logAudit({
    actorUserId: profile.id,
    actorRole: profile.global_role,
    brandId,
    action: "user_agent_access_updated",
    entityType: "user_agent_overrides",
    entityId: `${brandId}:${userId}:${agentId}`,
    before: {
      brand_id: brandId,
      user_id: userId,
      agent_id: agentId,
      is_enabled: previous?.is_enabled ?? false,
    },
    after: {
      brand_id: brandId,
      user_id: userId,
      agent_id: agentId,
      is_enabled: isEnabled,
    },
  });

  revalidatePath(ADMIN_PATH);
  revalidatePath("/agents");
  revalidatePath("/home", "layout");
  revalidatePath("/campaign-studio", "layout");
}


export async function setBrandStudioVisibility(input: { brandId: string; key: string; visible: boolean }) {
  await requirePlatformOwner(ADMIN_PATH);
  if (!input || typeof input.brandId !== "string" || typeof input.key !== "string" || typeof input.visible !== "boolean")
    return { error: "Invalid studio setting." };
  try {
    const brands = await liveStudioBrands();
    if (!brands.some(brand => brand.id === input.brandId)) return { error: "Studio settings are unavailable for this brand." };
    await centralStudioFetch(`brands/${input.brandId}/studios`, { key: input.key, visible: input.visible });
    revalidatePath(ADMIN_PATH);
    return { error: null };
  } catch (reason) {
    return { error: reason instanceof Error ? reason.message : "Could not save studio settings." };
  }
}
