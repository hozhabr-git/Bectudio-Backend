import "server-only";
import { cookies } from "next/headers";
import { z } from "zod";
import { ACCESS_COOKIE, readBackendUser } from "@/lib/backend/api";
import { checkRequestRateLimit } from "@/lib/rate-limit";

export async function ownerNoteRouteAuth(request: Request, brandId: string, mutate = false) {
  if (!z.string().uuid().safeParse(brandId).success) return { error: Response.json({ message: "Invalid brand" }, { status: 400 }) };
  if (mutate) {
    const origin = request.headers.get("origin");
    try {
      if (origin && new URL(origin).host !== request.headers.get("host")) return { error: Response.json({ message: "Invalid origin" }, { status: 403 }) };
    } catch { return { error: Response.json({ message: "Invalid origin" }, { status: 403 }) }; }
  }
  if (!await readBackendUser()) return { error: Response.json({ message: "Sign in first" }, { status: 401 }) };
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) return { error: Response.json({ message: "Sign in first" }, { status: 401 }) };
  return { token };
}
export async function ownerNoteRateLimit(brandId: string) {
  const result = await checkRequestRateLimit({ bucket: "owner-notes.process", identifiers: [brandId], limit: 30, windowSeconds: 3600 });
  return result.allowed ? null : Response.json({ message: "تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کنید." }, { status: 429 });
}

/** Bound chunked uploads too: Content-Length alone is not a size limit. */
export async function readOwnerNoteForm(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("درخواست خالی است.");
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      length += part.value.length;
      if (length > 31 * 1024 * 1024) { await reader.cancel(); throw new Error("حجم درخواست بیش از حد مجاز است."); }
      chunks.push(part.value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk,offset); offset += chunk.length; }
  return new Response(bytes,{headers:{"Content-Type":request.headers.get("content-type")??""}}).formData();
}

const activeBrands = new Set<string>();
export function beginOwnerNoteWork(brandId: string): (() => void) | null {
  if (activeBrands.has(brandId)) return null;
  activeBrands.add(brandId);
  return () => { activeBrands.delete(brandId); };
}
