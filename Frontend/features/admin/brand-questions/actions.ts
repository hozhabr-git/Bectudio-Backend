"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requirePlatformOwner } from "@/features/auth/queries";
import { BRAND_QUESTION_PATTERN } from "./queries";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAudit } from "@/lib/audit/logAudit";
import { CACHE_TAGS } from "@/lib/cache/tags";

export async function updateBrandQuestion(
  _state: { status: "idle" | "saved" | "error" }, data: FormData,
): Promise<{ status: "idle" | "saved" | "error" }> {
  const { profile } = await requirePlatformOwner("/admin/brand-brain-information/question-bank");
  const id = String(data.get("id") ?? "");
  const questionText = String(data.get("question_text") ?? "").trim();
  const helpText = String(data.get("help_text") ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(id) || !questionText || questionText.length > 5000 || helpText.length > 20000)
    return { status: "error" };
  const admin = createAdminClient();
  // The key constraint excludes Nazari's source records and every legacy bank.
  const { data: before, error: readError } = await admin.from("questions")
    .select("question_text,help_text").eq("id", id).like("key", BRAND_QUESTION_PATTERN).maybeSingle();
  if (readError || !before) return { status: "error" };
  const after = { question_text: questionText, help_text: helpText || null };
  const { data: updated, error } = await admin.from("questions")
    .update({ ...after, updated_at: new Date().toISOString() })
    .eq("id", id).like("key", BRAND_QUESTION_PATTERN).select("id").maybeSingle();
  if (error || !updated) return { status: "error" };
  await logAudit({ actorUserId: profile.id, actorRole: profile.global_role ?? "PLATFORM_OWNER",
    action: "intake_question_updated", entityType: "question", entityId: id, before, after });
  revalidateTag(CACHE_TAGS.intakeConfig, { expire: 0 });
  revalidatePath("/admin/brand-questions");
  revalidatePath("/admin/brand-brain-information", "layout");
  revalidatePath("/integrated-brand-brain/roadmap/questionnaire", "layout");
  return { status: "saved" };
}
