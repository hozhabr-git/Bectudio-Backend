import { randomUUID } from "node:crypto";
import { z } from "zod";
import { backendFetch } from "@/lib/backend/api";
import type { OwnerNoteRecord, OwnerNoteHistory } from "@/features/brand-owner-note/history-types";
import { attachmentMetadata, saveAttachment, deleteAttachment } from "@/features/brand-owner-note/attachments";
import { processOwnerNote } from "@/features/brand-owner-note/processing";
import { ownerNoteRouteAuth, ownerNoteRateLimit, readOwnerNoteForm, beginOwnerNoteWork } from "@/features/brand-owner-note/route-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 180;
type Context = { params: Promise<{ brandId: string }> };
export async function GET(request: Request, context: Context) {
  const { brandId } = await context.params;
  const auth = await ownerNoteRouteAuth(request, brandId);
  if ("error" in auth) return auth.error;
  const offset = Number(new URL(request.url).searchParams.get("offset") ?? 0);
  if (!Number.isInteger(offset) || offset < 0) return Response.json({ message: "Invalid offset" }, { status: 400 });
  const result = await backendFetch<OwnerNoteHistory>(`brands/${brandId}/owner-notes?offset=${offset}`, { token: auth.token });
  return Response.json(result.ok ? result.data : { message: result.message }, { status: result.ok ? 200 : result.status, headers: { "Cache-Control": "private, no-store" } });
}
export async function POST(request: Request, context: Context) {
  const { brandId } = await context.params;
  const auth = await ownerNoteRouteAuth(request, brandId, true);
  if ("error" in auth) return auth.error;
  // Check membership before parsing files or charging the model.
  const access = await backendFetch(`brands/${brandId}/owner-notes/edit-access`, { token: auth.token });
  if (!access.ok) return Response.json({ message: access.message }, { status: access.status });
  const limited = await ownerNoteRateLimit(brandId);
  if (limited) return limited;
  const release = beginOwnerNoteWork(brandId);
  if (!release) return Response.json({ message: "یک ملاحظه در حال پردازش است؛ کمی صبر کنید." }, { status: 409 });
  try {
  if (Number(request.headers.get("content-length") ?? 0) > 31 * 1024 * 1024) return Response.json({ message: "حجم درخواست بیش از حد مجاز است." }, { status: 413 });
  let saved: OwnerNoteRecord | null = null;
  const written: OwnerNoteRecord["attachments"] = [];
  try {
    const form = await readOwnerNoteForm(request);
    const id = z.string().uuid().parse(form.get("id") || randomUUID());
    const revision = z.coerce.number().int().min(0).parse(form.get("revision") ?? 0);
    const text = z.string().max(8000).parse(form.get("text") ?? "");
    const source = z.enum(["text","voice","attachment","mixed"]).parse(form.get("source") ?? "text");
    const keep = z.array(z.string().uuid()).max(3).parse(JSON.parse(String(form.get("keepAttachments") ?? "[]")));
    const previous = revision ? await backendFetch<OwnerNoteRecord>(`brands/${brandId}/owner-notes/${id}`, { token: auth.token }) : null;
    if (previous && (!previous.ok || !previous.data)) return Response.json({ message: previous.message }, { status: previous.status });
    const retained = (previous?.data?.attachments ?? []).filter(a => keep.includes(a.id));
    if (retained.length !== keep.length) throw new Error("پیوست انتخاب‌شده پیدا نشد.");
    const files = form.getAll("files").filter((file): file is File => file instanceof File && file.size > 0);
    if (retained.length + files.length > 3) throw new Error("برای هر ملاحظه حداکثر ۳ پیوست انتخاب کنید.");
    const added = files.map(file => attachmentMetadata(file,randomUUID()));
    if (!text.trim() && !retained.length && !added.length) throw new Error("متن ملاحظه را وارد کنید یا پیوست اضافه کنید.");
    // Backend enforces brand-owner access and optimistic revision before any file writes.
    const result = await backendFetch<OwnerNoteRecord>(`brands/${brandId}/owner-notes`, { token: auth.token, method: "POST", body: JSON.stringify({ id,revision,text,source,attachments: [...retained,...added] }) });
    if (!result.ok || !result.data) return Response.json({ message: result.message }, { status: result.status });
    saved = result.data;
    for (let i=0;i<files.length;i++) {
      await saveAttachment(brandId,added[i],Buffer.from(await files[i].arrayBuffer()));
      written.push(added[i]);
    }
    for (const attachment of previous?.data?.attachments ?? []) if (!keep.includes(attachment.id)) await deleteAttachment(brandId,attachment);
    const processed = await processOwnerNote(brandId,auth.token,saved);
    return Response.json(processed, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (saved) {
      const failure = await backendFetch<OwnerNoteRecord>(`brands/${brandId}/owner-notes/${saved.id}/process`, { token: auth.token, method: "POST", body: JSON.stringify({ revision: saved.revision, sourceText: saved.text, matches: [], error: "ملاحظه ذخیره شد اما خواندن پیوست کامل نشد. آن را ویرایش و پیوست را دوباره انتخاب کنید." }) });
      return Response.json(failure.ok ? failure.data : saved, { status: 200 });
    }
    await Promise.all(written.map(attachment => deleteAttachment(brandId,attachment)));
    const message = error instanceof Error && /[\u0600-\u06ff]/.test(error.message) ? error.message : "متن یا پیوست نامعتبر است.";
    return Response.json({ message }, { status: 400 });
  }
  } finally { release(); }
}
