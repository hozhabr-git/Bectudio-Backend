import { z } from "zod";
import { backendFetch } from "@/lib/backend/api";
import { ownerNoteRouteAuth } from "@/features/brand-owner-note/route-auth";

export async function PATCH(request: Request) {
  const parsed = z.object({ brandId: z.string().uuid(), questionId: z.string().uuid(), value: z.string().max(20000), expectedText: z.string().max(20000) }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ message: "پاسخ نامعتبر است؛ حداکثر ۲۰٬۰۰۰ نویسه مجاز است." }, { status: 400 });
  const { brandId, ...answer } = parsed.data;
  const auth = await ownerNoteRouteAuth(request, brandId, true);
  if ("error" in auth) return auth.error;
  const result = await backendFetch(`brands/${brandId}/intake/answers`, { token: auth.token, method: "PATCH", body: JSON.stringify(answer) });
  return Response.json(result.ok ? { saved: true } : { message: result.status === 409 ? "این پاسخ در جای دیگری تغییر کرده است. صفحه را تازه‌سازی کنید و دوباره ویرایش کنید." : result.message }, { status: result.ok ? 200 : result.status, headers: { "Cache-Control": "private, no-store" } });
}
