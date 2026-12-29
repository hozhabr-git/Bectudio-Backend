import { readFile } from "node:fs/promises";
import path from "node:path";
import { getCurrentUser, getUserProfileByAuthUserId } from "@/features/auth/queries";
import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import { isNazariBrand, nazariMedia, nazariVideos, nazariWorldImages } from "@/features/brand-world/catalog";

export const runtime = "nodejs";
export async function GET(request: Request, { params }: { params: Promise<{ asset: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: 401 });
  const profile = await getUserProfileByAuthUserId(user.id);
  if (!profile) return new Response(null, { status: 401 });
  const access = await getBrandAccessSummaryForProfile(profile.id);
  // Bind private files to the original tenant, not a user-editable brand name.
  const nazariBrandId = process.env.NAZARI_BRAND_ID || "861253a7-14f3-4c8b-b742-a851b3278ede";
  if (access.status !== "ACTIVE_ACCESS" || access.brandId !== nazariBrandId || !isNazariBrand(access.brandName)) return new Response(null, { status: 403 });
  const { asset } = await params;
  const media = [
    ...nazariMedia.map(item => ({ id: item.id, file: item.file, type: "image/webp" })),
    ...nazariWorldImages.map(item => ({ id: item.id, file: item.file, type: "image/webp" })),
    ...nazariVideos.flatMap(item => [{ id: item.id, file: item.file, type: "video/mp4" }, { id: `${item.id}-poster`, file: item.poster, type: "image/webp" }]),
  ].find(item => item.id === asset);
  if (!media) return new Response(null, { status: 404 });
  const bytes = await readFile(path.join(process.cwd(), "assets/nazari", media.file));
  const headers: Record<string, string> = { "Content-Type": media.type, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Accept-Ranges": "bytes" };
  const range = request.headers.get("range");
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    const size = bytes.length;
    const start = match?.[1] ? Number(match[1]) : Math.max(0, size - Number(match?.[2]));
    const end = match?.[1] && match?.[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    if (!match || (!match[1] && !match[2]) || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= size || end < start) {
      return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${size}` } });
    }
    return new Response(new Uint8Array(bytes.subarray(start, end + 1)), { status: 206, headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) } });
  }
  return new Response(new Uint8Array(bytes), { headers: { ...headers, "Content-Length": String(bytes.length) } });
}
