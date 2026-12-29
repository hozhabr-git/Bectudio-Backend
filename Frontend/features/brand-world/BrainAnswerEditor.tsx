"use client";
import { MarkdownContent } from "@/components/markdown/MarkdownContent";
import { BrandOwnerNoteEditor } from "@/features/brand-owner-note/components/BrandOwnerNoteEditor";
import type {
  IntakeAnswerValue,
  IntakeQuestion,
  IntakeSession,
} from "@/features/questionnaire/types";
import { useI18n } from "@/lib/i18n/locale-provider";
import { formatBrainAnswer } from "./answer-format";

export function BrainAnswerEditor({
  question,
  session,
  value,
  canEdit = false,
}: {
  question: IntakeQuestion;
  session: IntakeSession;
  canEdit?: boolean;
  value: IntakeAnswerValue;
}) {
  const { locale } = useI18n();
  const fa = locale === "fa";
  const answer = Array.isArray(value) ? value.join("، ") : String(value ?? "");
  return (
    <div dir={fa ? "rtl" : "ltr"} className="space-y-5 pb-5 text-start">
      {question.helpText?.startsWith("منبع:") && (
        <p className="text-xs text-muted-foreground">{question.helpText}</p>
      )}
      <MarkdownContent
        markdown={formatBrainAnswer(
          answer || (fa ? "هنوز پاسخی ثبت نشده است." : "No answer yet."),
        )}
      />
      {canEdit && (
        <details className="rounded-xl border p-4">
          <summary className="cursor-pointer text-center text-sm font-medium">
            {fa
              ? "تغییر پاسخ با دستور — گفتگو، صدا یا فایل"
              : "Change this answer by command — chat, voice or file"}
          </summary>
          <div className="mt-4">
            <BrandOwnerNoteEditor
              brandId={session.brandId}
              initialNote={
                fa
                  ? `در پاسخ سؤال ${question.orderIndex} (${question.questionText}): `
                  : `For answer ${question.orderIndex} (${question.questionText}): `
              }
              canEdit
              compact
            />
          </div>
        </details>
      )}
    </div>
  );
}
