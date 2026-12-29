import { z } from "zod";
import { backendFetch } from "@/lib/backend/api";
import { ownerNoteRouteAuth } from "@/features/brand-owner-note/route-auth";
import { deleteAttachment } from "@/features/brand-owner-note/attachments";
import {
  brainAttachmentKinds,
  type BrainAttachment,
} from "@/features/brain-attachments/types";
type Context = { params: Promise<{ brandId: string; id: string }> };
export async function PATCH(request: Request, context: Context) {
  const { brandId, id } = await context.params;
  const auth = await ownerNoteRouteAuth(request, brandId, true);
  if ("error" in auth) return auth.error;
  if (!z.string().uuid().safeParse(id).success)
    return Response.json({ message: "Invalid attachment" }, { status: 400 });
  const body = z
    .object({
      title: z.string().trim().min(1).max(200),
      kind: z.enum(brainAttachmentKinds),
      description: z.string().max(8000),
      questionId: z.string().uuid().nullable(),
      revision: z.number().int().positive(),
    })
    .safeParse(await request.json().catch(() => null));
  if (!body.success)
    return Response.json(
      { message: "Invalid attachment details" },
      { status: 400 },
    );
  const result = await backendFetch<BrainAttachment>(
    `brands/${brandId}/brain-attachments/${id}`,
    { token: auth.token, method: "PATCH", body: JSON.stringify(body.data) },
  );
  return Response.json(
    result.ok
      ? result.data
      : {
          message:
            result.status === 409
              ? "پیوست تغییر کرده است. صفحه را تازه‌سازی کنید."
              : result.message,
        },
    { status: result.ok ? 200 : result.status },
  );
}
export async function DELETE(request: Request, context: Context) {
  const { brandId, id } = await context.params;
  const auth = await ownerNoteRouteAuth(request, brandId, true);
  if ("error" in auth) return auth.error;
  const revision = z.coerce
    .number()
    .int()
    .positive()
    .safeParse(new URL(request.url).searchParams.get("revision"));
  if (!z.string().uuid().safeParse(id).success || !revision.success)
    return Response.json({ message: "Invalid attachment" }, { status: 400 });
  const result = await backendFetch<Pick<BrainAttachment, "file">>(
    `brands/${brandId}/brain-attachments/${id}?revision=${revision.data}`,
    { token: auth.token, method: "DELETE" },
  );
  if (!result.ok || !result.data)
    return Response.json(
      { message: result.message },
      { status: result.status },
    );
  await deleteAttachment(brandId, result.data.file);
  return Response.json({ deleted: true });
}
