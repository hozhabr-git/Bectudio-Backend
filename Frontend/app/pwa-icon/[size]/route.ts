import path from "node:path";
import sharp from "sharp";

export const runtime = "nodejs";
export const dynamic = "force-static";

export function generateStaticParams() {
  return ["180", "192", "512"].map(size => ({ size }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size } = await params;
  if (!["180", "192", "512"].includes(size)) return new Response(null, { status: 404 });
  const icon = await sharp(path.join(process.cwd(), "public/square-sign.png"))
    .resize(Number(size), Number(size), { fit: "contain", background: "#ffffff" })
    .flatten({ background: "#ffffff" }).png().toBuffer();
  return new Response(new Uint8Array(icon), {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" },
  });
}
