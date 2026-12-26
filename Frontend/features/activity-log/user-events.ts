import "server-only";

import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import { recordRemoteActivity } from "@/lib/activity-log/remote";
import { logServerError } from "@/lib/logging/server";
import { createAdminClient } from "@/lib/supabase/admin";

type ActivityUser = {
  id: string;
  email: string;
};

export async function recordLoginActivity(user: ActivityUser) {
  try {
    const summary = await getBrandAccessSummaryForProfile(user.id).catch(
      () => null,
    );
    await recordRemoteActivity({
      event: "user_login",
      area: "login",
      userId: user.id,
      userEmail: user.email,
      brandId: summary?.brandId ?? null,
      brandName: summary?.brandName ?? null,
      stepKey: "login",
      stepLabel: "Signed in",
    });
  } catch (error) {
    logServerError({
      label: "[activity-log] login write failed",
      error,
      metadata: { userId: user.id },
    });
  }
}

export async function recordQuestionnaireStepActivity({
  user,
  sessionId,
  questionId,
}: {
  user: ActivityUser;
  sessionId: string;
  questionId: string;
}) {
  try {
    const admin = createAdminClient();
    const [{ data: session }, { data: question }] = await Promise.all([
      admin
        .from("intake_sessions")
        .select("brand_id")
        .eq("id", sessionId)
        .maybeSingle(),
      admin
        .from("questions")
        .select("key, question_text, section_id")
        .eq("id", questionId)
        .maybeSingle(),
    ]);
    const brandId =
      session && typeof session.brand_id === "string" ? session.brand_id : null;
    const sectionId =
      question && typeof question.section_id === "string"
        ? question.section_id
        : null;
    const [{ data: section }, { data: brand }] = await Promise.all([
      sectionId
        ? admin
            .from("question_sections")
            .select("key, title")
            .eq("id", sectionId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      brandId
        ? admin.from("brands").select("name").eq("id", brandId).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    const sectionTitle =
      section && typeof section.title === "string" ? section.title : "Questionnaire";
    const sectionKey =
      section && typeof section.key === "string" ? section.key : "";
    const questionText =
      question && typeof question.question_text === "string"
        ? question.question_text
        : "Question";
    const questionKey =
      question && typeof question.key === "string" ? question.key : questionId;
    await recordRemoteActivity({
      event: "questionnaire_step",
      area: "questionnaire",
      userId: user.id,
      userEmail: user.email,
      brandId,
      brandName: brand && typeof brand.name === "string" ? brand.name : null,
      stepKey: sectionKey ? `${sectionKey}/${questionKey}` : questionKey,
      stepLabel: `${sectionTitle}: ${questionText}`,
      detail: {
        sessionId,
        questionId,
        sectionKey: sectionKey || null,
      },
    });
  } catch (error) {
    logServerError({
      label: "[activity-log] questionnaire step write failed",
      error,
      metadata: { sessionId, questionId },
    });
  }
}

export async function recordQuestionnaireSubmittedActivity({
  user,
  sessionId,
  brandId,
  brandName,
}: {
  user: ActivityUser;
  sessionId: string;
  brandId?: string | null;
  brandName?: string | null;
}) {
  try {
    let resolvedName = brandName ?? null;
    if (!resolvedName && brandId) {
      const admin = createAdminClient();
      const { data: brand } = await admin
        .from("brands")
        .select("name")
        .eq("id", brandId)
        .maybeSingle();
      resolvedName =
        brand && typeof brand.name === "string" ? brand.name : null;
    }
    await recordRemoteActivity({
      event: "questionnaire_submitted",
      area: "questionnaire",
      userId: user.id,
      userEmail: user.email,
      brandId,
      brandName: resolvedName,
      stepKey: "submit",
      stepLabel: "Submitted the questionnaire",
      detail: { sessionId },
    });
  } catch (error) {
    logServerError({
      label: "[activity-log] questionnaire submit write failed",
      error,
      metadata: { sessionId },
    });
  }
}

export async function recordPartStepActivity({
  user,
  brandId,
  brandName,
  area,
  stepKey,
  stepLabel,
  detail,
}: {
  user: ActivityUser;
  brandId?: string | null;
  brandName?: string | null;
  area: string;
  stepKey: string;
  stepLabel: string;
  detail?: Record<string, string | number | boolean | null>;
}) {
  try {
    await recordRemoteActivity({
      event: "part_step",
      area,
      userId: user.id,
      userEmail: user.email,
      brandId,
      brandName,
      stepKey,
      stepLabel,
      detail,
    });
  } catch (error) {
    logServerError({
      label: "[activity-log] part step write failed",
      error,
      metadata: { area, stepKey },
    });
  }
}
