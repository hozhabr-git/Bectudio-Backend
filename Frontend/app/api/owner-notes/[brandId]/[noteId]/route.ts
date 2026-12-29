import { z } from "zod";
import { backendFetch } from "@/lib/backend/api";
import type { OwnerNoteRecord } from "@/features/brand-owner-note/history-types";
import { deleteAttachment } from "@/features/brand-owner-note/attachments";
import { processOwnerNote } from "@/features/brand-owner-note/processing";
import { ownerNoteRouteAuth, ownerNoteRateLimit, beginOwnerNoteWork } from "@/features/brand-owner-note/route-auth";
export const runtime = "nodejs";
export const maxDuration = 180;
type Context = { params: Promise<{ brandId: string; noteId: string }> };
export async function DELETE(request: Request, context: Context) {
  const { brandId, noteId } = await context.params;
  const auth = await ownerNoteRouteAuth(request,brandId,true);
  if ("error" in auth) return auth.error;
  if (!z.string().uuid().safeParse(noteId).success) return Response.json({ message: "Invalid note" }, { status: 400 });
  const revision = Number(new URL(request.url).searchParams.get("revision"));
  if (!Number.isInteger(revision) || revision < 1) return Response.json({ message: "Invalid revision" }, { status: 400 });
  const result = await backendFetch<{ id: string; attachments: OwnerNoteRecord["attachments"] }>(`brands/${brandId}/owner-notes/${noteId}?revision=${revision}`, { token: auth.token, method: "DELETE" });
  if (!result.ok || !result.data) return Response.json({ message: result.message }, { status: result.status });
  await Promise.all(result.data.attachments.map(attachment => deleteAttachment(brandId,attachment)));
  return Response.json({ id: noteId });
}
export async function POST(request: Request, context: Context) {
  const { brandId,noteId } = await context.params;
  const auth = await ownerNoteRouteAuth(request,brandId,true);
  if ("error" in auth) return auth.error;
  if (!z.string().uuid().safeParse(noteId).success) return Response.json({ message: "Invalid note" }, { status: 400 });
  const note = await backendFetch<OwnerNoteRecord>(`brands/${brandId}/owner-notes/${noteId}`, { token: auth.token });
  if (!note.ok || !note.data) return Response.json({ message: note.message }, { status: note.status });
  // Authorize processing with the backend owner guard before calling any model.
  const authorization = await backendFetch(`brands/${brandId}/owner-notes/edit-access`, { token: auth.token });
  if (!authorization.ok) return Response.json({ message: authorization.message }, { status: authorization.status });
  const limited = await ownerNoteRateLimit(brandId);
  if (limited) return limited;
  const release = beginOwnerNoteWork(brandId);
  if (!release) return Response.json({ message: "یک ملاحظه در حال پردازش است؛ کمی صبر کنید." }, { status: 409 });
  try { return Response.json(await processOwnerNote(brandId,auth.token,note.data), { headers: { "Cache-Control": "private, no-store" } }); }
  finally { release(); }
}
