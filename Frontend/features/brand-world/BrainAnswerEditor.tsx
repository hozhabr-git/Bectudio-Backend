"use client";
import { MarkdownContent } from "@/components/markdown/MarkdownContent";
import { BrandOwnerNoteEditor } from "@/features/brand-owner-note/components/BrandOwnerNoteEditor";
import type {
  IntakeAnswerValue,
  IntakeQuestion,
  IntakeSession,
} from "@/features/questionnaire/types";
import { useI18n } from "@/lib/i18n/locale-provider";
import type { OwnerNoteRecord } from "@/features/brand-owner-note/history-types";
import { formatBrainAnswer } from "./answer-format";

export function BrainAnswerEditor({
  question,
  session,
  value,
  canEdit = false,
  onApplied,
}: {
  question: IntakeQuestion;
  session: IntakeSession;
  canEdit?: boolean;
  value: IntakeAnswerValue;
  onApplied?: (record: Pick<OwnerNoteRecord, "brandId" | "status" | "matches">) => void;
}) {
  const { locale } = useI18n();
  const fa = locale === "fa";
  const answer = Array.isArray(value) ? value.join("، ") : String(value ?? "");
  const hasAnswer = Array.isArray(value)
    ? value.some(item => String(item).trim().length > 0)
    : answer.trim().length > 0;
  return (
    <div dir={fa ? "rtl" : "ltr"} className="space-y-5 pb-5 text-start">
      {question.helpText?.startsWith("منبع:") && (
        <p className="text-xs text-muted-foreground">{question.helpText}</p>
      )}
      {(hasAnswer || !canEdit) && <div className={hasAnswer ? "rounded-xl border border-emerald-500/15 bg-emerald-500/10 p-4" : undefined} data-saved-answer={hasAnswer || undefined}><MarkdownContent
        markdown={formatBrainAnswer(
          (hasAnswer ? answer : "") || (fa ? "هنوز پاسخی ثبت نشده است." : "No answer yet."),
        )}
      /></div>}
      {canEdit && (
        <details open={!hasAnswer} className="rounded-xl border p-4">
          <summary className="cursor-pointer text-center text-sm font-medium">
            {hasAnswer
              ? fa
                ? "تغییر پاسخ با دستور — گفتگو، صدا یا فایل"
                : "Change this answer by command — chat, voice or file"
              : fa
                ? "ثبت پاسخ — متن، صدا یا فایل"
                : "Add an answer — text, voice or file"}
          </summary>
          <div className="mt-4">
            <BrandOwnerNoteEditor
              brandId={session.brandId}
              key={`${question.id}:${answer}`}
              initialNote={hasAnswer ? answer : ""}
              onApplied={onApplied}
              answerQuestion={question}
              canEdit
              compact
            />
          </div>
        </details>
      )}
    </div>
  );
}
