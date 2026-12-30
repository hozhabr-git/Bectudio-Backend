import "server-only";
import { z } from "zod";
import { readBackendUser } from "@/lib/backend/api";
import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import { getBrainBrand } from "@/features/admin/brand-brain-information/queries";
import { checkRequestRateLimit } from "@/lib/rate-limit";

export function privateJson(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}
export async function authorizeProviderSettings(request: Request, brandId?: string) {
  if (brandId !== undefined && !z.string().uuid().safeParse(brandId).success) return { error: privateJson({ message: "Invalid brand" }, 400) };
  if (request.method !== "GET") {
    try {
      const origin = request.headers.get("origin");
      const host = request.headers.get("host") ?? new URL(request.url).host;
      if (!origin || new URL(origin).host !== host) return { error: privateJson({ message: "Invalid origin" }, 403) };
    } catch { return { error: privateJson({ message: "Invalid origin" }, 403) }; }
  }
  const user = await readBackendUser();
  if (!user) return { error: privateJson({ message: "Sign in first" }, 401) };
  const admin = user.superAdmin || user.globalRole === "platform_owner";
  if (!brandId && !admin) return { error: privateJson({ message: "Administrator access required" }, 403) };
  if (brandId) {
    if (admin) {
      if (!await getBrainBrand(brandId)) return { error: privateJson({ message: "Brand not found" }, 404) };
    } else {
      // Resolve the authenticated membership from the current tenant, never a
      // client-supplied role or brand ID alone.
      const access = await getBrandAccessSummaryForProfile(user.id);
      if (access.status !== "ACTIVE_ACCESS" || access.brandId !== brandId || !["OWNER", "brand_owner"].includes(access.membershipRole ?? ""))
        return { error: privateJson({ message: "Brand owner access required" }, 403) };
    }
  }
  if (request.method !== "GET") {
    const limit = await checkRequestRateLimit({ bucket: "provider-settings.write", identifiers: [user.id], limit: 30, windowSeconds: 300 });
    if (!limit.allowed) return { error: privateJson({ message: "Too many requests" }, 429) };
  }
  return { user, admin };
}
export async function readSettingsBody(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) throw new Error("Invalid request");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Invalid request");
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 8192) { await reader.cancel(); throw new Error("Request too large"); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}
