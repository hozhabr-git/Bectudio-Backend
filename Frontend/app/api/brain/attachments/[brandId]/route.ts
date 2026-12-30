import { randomUUID } from "node:crypto";
import { z } from "zod";
import { backendFetch } from "@/lib/backend/api";
import { logServerError } from "@/lib/logging/server";
import {
  ownerNoteRouteAuth,
  ownerNoteRateLimit,
  readOwnerNoteForm,
  beginOwnerNoteWork,
} from "@/features/brand-owner-note/route-auth";
import {
  attachmentMetadata,
  saveAttachment,
  extractOwnerAttachment,
  deleteAttachment,
} from "@/features/brand-owner-note/attachments";
import {
  brainAttachmentKinds,
  type BrainAttachment,
} from "@/features/brain-attachments/types";
export const runtime = "nodejs";
export const maxDuration = 150;
type Context = { params: Promise<{ brandId: string }> };
export async function GET(request: Request, context: Context) {
  const { brandId } = await context.params;
  const auth = await ownerNoteRouteAuth(request, brandId);
  if ("error" in auth) return auth.error;
  const result = await backendFetch<BrainAttachment[]>(
    `brands/${brandId}/brain-attachments`,
    { token: auth.token },
  );
  return Response.json(result.ok ? result.data : { message: result.message }, {
    status: result.ok ? 200 : result.status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
export async function POST(request: Request, context: Context) {
  const { brandId } = await context.params;
  const auth = await ownerNoteRouteAuth(request, brandId, true);
  if ("error" in auth) return auth.error;
  const access = await backendFetch(
    `brands/${brandId}/owner-notes/edit-access`,
    { token: auth.token },
  );
  if (!access.ok)
    return Response.json(
      { message: access.message },
      { status: access.status },
    );
  const limited = await ownerNoteRateLimit(brandId);
  if (limited) return limited;
  const release = beginOwnerNoteWork(brandId);
  if (!release)
    return Response.json(
      { message: "درخواست قبلی هنوز در حال پردازش است." },
      { status: 409 },
    );
  let attachment;
  let uploaded = false;
  let persisted = false;
  try {
    const form = await readOwnerNoteForm(request);
    const title = z.string().trim().min(1).max(200).parse(form.get("title"));
    const kind = z.enum(brainAttachmentKinds).parse(form.get("kind"));
    const description = z
      .string()
      .max(8000)
      .parse(form.get("description") ?? "");
    const questionId = z
      .string()
      .uuid()
      .nullable()
      .parse(form.get("questionId") || null);
    const file = form.get("file");
    if (!(file instanceof File)) throw new Error("یک فایل انتخاب کنید.");
    attachment = attachmentMetadata(file, randomUUID());
    await saveAttachment(
      brandId,
      attachment,
      Buffer.from(await file.arrayBuffer()),
    );
    uploaded = true;
    const extractedText = await extractOwnerAttachment(brandId, attachment, {
      visualReference: true,
    });
    const result = await backendFetch<BrainAttachment>(
      `brands/${brandId}/brain-attachments`,
      {
        token: auth.token,
        method: "POST",
        body: JSON.stringify({
          id: attachment.id,
          revision: 1,
          title,
          kind,
          description,
          questionId,
          file: attachment,
          extractedText,
        }),
      },
    );
    if (!result.ok)
      return Response.json(
        { message: result.message },
        { status: result.status },
      );
    persisted = true;
    return Response.json(result.data, {
      status: 201,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (reason) {
    logServerError({ label: "brain-attachments.upload", error: reason, metadata: { brandId } });
    return Response.json(
      {
        message:
          reason instanceof Error && /[\u0600-\u06ff]/.test(reason.message)
            ? reason.message
            : "افزودن پیوست انجام نشد. عنوان و فایل را بررسی کنید.",
      },
      { status: 400 },
    );
  } finally {
    try {
      if (attachment && uploaded && !persisted) await deleteAttachment(brandId, attachment);
    } catch (error) {
      // Cleanup must never replace the JSON response for the original failure.
      logServerError({ label: "brain-attachments.cleanup", error, metadata: { brandId, attachmentId: attachment?.id } });
    } finally {
      release();
    }
  }
}
