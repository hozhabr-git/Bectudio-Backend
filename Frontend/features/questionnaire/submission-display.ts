import { isIntakeAnswerComplete } from "@/features/questionnaire/schemas";
import type {
  IntakeAnswerValue,
  IntakeSnapshotJson,
} from "@/features/questionnaire/types";

export function formatSubmissionAnswer(value: IntakeAnswerValue) {
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

export function filledSubmissionSections(snapshot: IntakeSnapshotJson) {
  return snapshot.sections
    .map((section) => ({
      id: section.id,
      title: section.title,
      questions: section.questions
        .filter((question) =>
          isIntakeAnswerComplete(question.answer.value),
        )
        .map((question) => ({
          id: question.id,
          questionText: question.questionText,
          answer: formatSubmissionAnswer(question.answer.value),
        })),
    }))
    .filter((section) => section.questions.length > 0);
}
