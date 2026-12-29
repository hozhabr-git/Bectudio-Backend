import { z } from "zod";
import { backendFetch } from "@/lib/backend/api";
import { ownerNoteRouteAuth } from "@/features/brand-owner-note/route-auth";
import { readAttachment } from "@/features/brand-owner-note/attachments";
import type { BrainAttachment } from "@/features/brain-attachments/types";
export async function GET(
  request: Request,
  context: { params: Promise<{ brandId: string; id: string }> },
) {
  const { brandId, id } = await context.params;
  const auth = await ownerNoteRouteAuth(request, brandId);
  if ("error" in auth) return auth.error;
  if (!z.string().uuid().safeParse(id).success)
    return new Response(null, { status: 404 });
  const result = await backendFetch<BrainAttachment>(
    `brands/${brandId}/brain-attachments/${id}`,
    { token: auth.token },
  );
  if (!result.ok || !result.data)
    return new Response(null, { status: result.status });
  try {
    const file = result.data.file,
      bytes = await readAttachment(brandId, file);
    const inline = ["image/png", "image/jpeg", "image/webp"].includes(
      file.mimeType,
    );
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": file.mimeType,
        "Content-Length": String(bytes.length),
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
