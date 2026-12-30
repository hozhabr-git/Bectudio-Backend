import { randomUUID } from "node:crypto";
import { backendFetch } from "@/lib/backend/api";
import { logServerError } from "@/lib/logging/server";
import { attachmentMetadata, saveAttachment, extractOwnerAttachment, deleteAttachment } from "@/features/brand-owner-note/attachments";
import { ownerNoteRouteAuth, ownerNoteRateLimit, readOwnerNoteForm } from "@/features/brand-owner-note/route-auth";
export const runtime = "nodejs";
export const maxDuration = 120;
export async function POST(request: Request, context: { params: Promise<{ brandId: string }> }) {
  const { brandId } = await context.params;
  const auth = await ownerNoteRouteAuth(request, brandId, true);
  if ("error" in auth) return auth.error;
  const access = await backendFetch(`brands/${brandId}/studio-visibility`, { token: auth.token });
  if (!access.ok) return Response.json({ message: access.message }, { status: access.status });
  const limited = await ownerNoteRateLimit(brandId);
  if (limited) return limited;
  let attachment;
  let uploaded = false;
  try {
    const form = await readOwnerNoteForm(request);
    const files = form.getAll("file");
    if (files.length !== 1 || !(files[0] instanceof File)) throw new Error("یک فایل انتخاب کنید.");
    attachment = attachmentMetadata(files[0], randomUUID());
    await saveAttachment(brandId, attachment, Buffer.from(await files[0].arrayBuffer()));
    uploaded = true;
    const text = await extractOwnerAttachment(brandId, attachment);
    return Response.json({ name: attachment.name, text }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return Response.json({ message: error instanceof Error && /[\u0600-\u06ff]/.test(error.message) ? error.message : "خواندن فایل انجام نشد. دوباره تلاش کنید." }, { status: 400 });
  } finally {
    try {
      if (attachment && uploaded) await deleteAttachment(brandId, attachment);
    } catch (error) {
      logServerError({ label: "brain-import.cleanup", error, metadata: { brandId, attachmentId: attachment?.id } });
    }
  }
}
