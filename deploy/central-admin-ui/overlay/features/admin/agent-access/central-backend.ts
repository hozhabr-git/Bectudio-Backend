import "server-only";
import { cache } from "react";
import { requirePlatformOwner } from "@/features/auth/queries";
import { createClient } from "@/lib/supabase/server";

export type LiveBrand = { id: string; name: string; status: string };
export type LiveStudioWorkspace = {
  brand: LiveBrand;
  visibility: Record<string, boolean>;
  agents: Array<{ id: string; key: string; name: string }>;
  skills: Array<{ key: string; name: string }>;
  members: Array<{ userId: string; email: string; fullName: string | null; role: string }>;
  overrides: Array<{ userId: string; agentId: string; isEnabled: boolean }>;
};

const sessionToken = cache(async () => {
  await requirePlatformOwner("/admin/agent-access");
  const supabase = await createClient();
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session?.access_token) throw new Error("Please sign in again to manage studio access.");
  return session.access_token;
});

export async function centralStudioFetch<T>(path: string, body?: unknown): Promise<T> {
  const token = await sessionToken();
  const base = process.env.CENTRAL_STUDIO_BACKEND_URL?.replace(/\/$/, "");
  if (!base) throw new Error("The studio backend is not configured.");
  let response: Response;
  try {
    response = await fetch(`${base}/central-admin/studio-access/${path}`, {
      method: body === undefined ? "GET" : "PATCH",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new Error("The studio backend is unavailable. Please try again.");
  }
  if (response.status === 401) throw new Error("Please sign in again to manage studio access.");
  if (response.status === 403) throw new Error("Platform administrator access is required.");
  if (!response.ok) throw new Error("Could not load or save studio access. Please try again.");
  const result = await response.json() as { success: boolean; data: T };
  if (!result.success) throw new Error("Could not load or save studio access.");
  return result.data;
}

export const liveStudioBrands = cache(async (): Promise<LiveBrand[]> => {
  if (!process.env.CENTRAL_STUDIO_BACKEND_URL) return [];
  return centralStudioFetch<LiveBrand[]>("brands");
});
