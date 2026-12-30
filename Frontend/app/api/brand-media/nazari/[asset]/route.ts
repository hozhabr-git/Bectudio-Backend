import { serveBrandMedia } from "@/features/brand-world/media-route";
export const runtime = "nodejs";
// Retain existing private media links, with their original tenant restriction.
export async function GET(request: Request, { params }: { params: Promise<{ asset: string }> }) {
  return serveBrandMedia(request, (await params).asset, process.env.NAZARI_BRAND_ID || "861253a7-14f3-4c8b-b742-a851b3278ede");
}
