"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";

import { requirePlatformOwner } from "@/features/auth/queries";
import { ACCESS_COOKIE, backendFetch } from "@/lib/backend/api";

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
  await requirePlatformOwner(ADMIN_PATH);

  const brandId = readString(formData, "brand_id");
  const userId = readString(formData, "user_id");
  const agentId = readString(formData, "agent_id");
  const agentKey = readString(formData, "agent_key");
  const isEnabled = readBoolean(formData, "is_enabled");

  if (!brandId || !userId || !agentId || !agentKey || isEnabled === null) {
    return;
  }

  const token = (await cookies()).get(ACCESS_COOKIE)?.value ?? null;
  if (!token) return;

  const result = await backendFetch(`admin/brands/${brandId}/agent-access`, {
    method: "PATCH",
    token,
    body: JSON.stringify({ userId, agentId, agentKey, isEnabled }),
  });
  if (!result.ok) throw new Error(result.message || "Could not update access.");

  revalidatePath(ADMIN_PATH);
  revalidatePath("/agents");
  revalidatePath("/home", "layout");
  revalidatePath("/campaign-studio", "layout");
}

export async function setBrandStudioVisibility(input: { brandId: string; key: string; visible: boolean }) {
  await requirePlatformOwner(ADMIN_PATH);
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) return { error: "Sign in again." };
  const result = await backendFetch(`admin/brands/${input.brandId}/agent-access/studios`, {
    method: "PATCH", token, body: JSON.stringify({ key: input.key, visible: input.visible }),
  });
  if (!result.ok) return { error: result.message || "Could not save studio settings." };
  revalidatePath(ADMIN_PATH);
  revalidatePath("/", "layout");
  return { error: null };
}
