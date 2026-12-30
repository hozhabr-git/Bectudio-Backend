import { withExecutionBrand } from "@/features/provider-settings/runtime";
import { randomUUID } from "node:crypto";
import { backendFetch } from "@/lib/backend/api";
import { attachmentMetadata, extractOwnerAttachmentBytes } from "@/features/brand-owner-note/attachments";
import { ownerNoteRouteAuth, ownerNoteRateLimit, readOwnerNoteForm, beginOwnerNoteWork } from "@/features/brand-owner-note/route-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 180;

export async function POST(request: Request, context: { params: Promise<{ brandId: string }> }) {
  const { brandId } = await context.params;
  const auth = await ownerNoteRouteAuth(request, brandId, true);
  if (auth.error) return auth.error;
  const access = await backendFetch(`brands/${brandId}/owner-notes/edit-access`, { token: auth.token });
  if (!access.ok) return Response.json({ message: access.message }, { status: access.status });
  const limited = await ownerNoteRateLimit(brandId);
  if (limited) return limited;
  const release = beginOwnerNoteWork(brandId);
  if (!release) return Response.json({ message: "در حال پردازش فایل؛ کمی صبر کنید." }, { status: 409 });
  try {
    if (Number(request.headers.get("content-length") ?? 0) > 31 * 1024 * 1024) return Response.json({ message: "حجم درخواست بیش از حد مجاز است." }, { status: 413 });
    const form = await readOwnerNoteForm(request);
    const files = form.getAll("files");
    if (!files.length || files.length > 3 || files.some(file => !(file instanceof File))) throw new Error("۱ تا ۳ فایل انتخاب کنید.");
    const uploads = (files as File[]).map(file => ({ file, metadata: attachmentMetadata(file, randomUUID()) }));
    const texts: string[] = [];
    for (const { file, metadata } of uploads) {
      const bytes = Buffer.from(await file.arrayBuffer());
      texts.push(await withExecutionBrand(brandId, () => extractOwnerAttachmentBytes(bytes, metadata)));
    }
    const text = texts.join("\n\n");
    if (text.length > 8000) throw new Error("متن فایل‌ها بیش از ۸۰۰۰ نویسه است؛ بخش مرتبط را در فایل کوچک‌تری انتخاب کنید.");
    return Response.json({ text }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return Response.json({ message: error instanceof Error ? error.message : "خواندن فایل انجام نشد." }, { status: 400 });
  } finally { release(); }
}
