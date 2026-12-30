import { serveBrandMedia } from "@/features/brand-world/media-route";
export const runtime = "nodejs";
export async function GET(request: Request, { params }: { params: Promise<{ asset: string }> }) {
  return serveBrandMedia(request, (await params).asset);
}
