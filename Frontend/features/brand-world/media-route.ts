import "server-only";
import { getCurrentUser, getUserProfileByAuthUserId } from "@/features/auth/queries";
import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import { createAdminClient } from "@/lib/supabase/admin";
import { BRAND_MEDIA_BUCKET } from "./media-server";

export async function serveBrandMedia(request: Request, asset: string, requiredBrandId?: string) {
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: 401 });
  const profile = await getUserProfileByAuthUserId(user.id);
  if (!profile) return new Response(null, { status: 401 });
  const access = await getBrandAccessSummaryForProfile(profile.id);
  if (access.status !== "ACTIVE_ACCESS" || !access.brandId || (requiredBrandId && access.brandId !== requiredBrandId))
    return new Response(null, { status: 403 });
  if (!/^[a-zA-Z0-9_-]+$/.test(asset)) return new Response(null, { status: 404 });
  const admin = createAdminClient();
  const { data: media, error } = await admin.from("brand_media_assets")
    .select("storage_path,mime_type").eq("brand_id", access.brandId).eq("id", asset).maybeSingle();
  if (error) return new Response(null, { status: 503 });
  if (!media || !media.storage_path.startsWith(`${access.brandId}/`)) return new Response(null, { status: 404 });
  const { data, error: signingError } = await admin.storage.from(BRAND_MEDIA_BUCKET).createSignedUrl(media.storage_path, 60);
  if (signingError || !data) return new Response(null, { status: 503 });
  const range = request.headers.get("range");
  const upstream = await fetch(data.signedUrl, { headers: range ? { Range: range } : undefined, cache: "no-store" });
  const headers = new Headers({ "Content-Type": media.mime_type, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
  for (const name of ["content-length", "content-range", "accept-ranges"]) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name,value);
  }
  return new Response(upstream.body, { status: upstream.status, headers });
}
