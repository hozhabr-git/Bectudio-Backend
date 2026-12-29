import { z } from "zod";
import { backendFetch } from "@/lib/backend/api";
import { ownerNoteRouteAuth } from "@/features/brand-owner-note/route-auth";
import { readAttachment } from "@/features/brand-owner-note/attachments";
import type { OwnerNoteRecord } from "@/features/brand-owner-note/history-types";
export const runtime = "nodejs";
export async function GET(request: Request, context: { params: Promise<{ brandId:string; noteId:string; attachmentId:string }> }) {
  const { brandId,noteId,attachmentId } = await context.params;
  const auth = await ownerNoteRouteAuth(request,brandId);
  if ("error" in auth) return auth.error;
  if (![noteId,attachmentId].every(id => z.string().uuid().safeParse(id).success)) return new Response(null,{status:404});
  const note = await backendFetch<OwnerNoteRecord>(`brands/${brandId}/owner-notes/${noteId}`, { token: auth.token });
  if (!note.ok) return new Response(null,{status:note.status});
  const attachment = note.data?.attachments.find(item => item.id === attachmentId);
  if (!attachment) return new Response(null,{status:404});
  try {
    const bytes = await readAttachment(brandId,attachment);
    return new Response(new Uint8Array(bytes), { headers: {
      "Content-Type": "application/octet-stream", "Content-Length": String(bytes.length),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(attachment.name)}`,
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    } });
  } catch { return new Response(null,{status:404}); }
}
