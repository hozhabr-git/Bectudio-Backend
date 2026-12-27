import {
  parseQuestionOptions,
  resolveQuestionInputKind,
} from "@/features/questionnaire/schemas";
import type {
  IntakeAnswerValue,
  IntakeQuestion,
} from "@/features/questionnaire/types";

function normalizeSpeech(value: string) {
  return value.trim().toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ");
}

function matchesYes(value: string) {
  return ["yes", "yeah", "yep", "true", "confirm", "بله", "آره", "آری"].includes(
    normalizeSpeech(value),
  );
}

function matchesNo(value: string) {
  return ["no", "nope", "false", "نه", "نخیر"].includes(normalizeSpeech(value));
}

function matchOption(
  spoken: string,
  options: Array<{ label: string; value: string }>,
) {
  const needle = normalizeSpeech(spoken);
  if (!needle) return null;
  return (
    options.find((option) => normalizeSpeech(option.label) === needle) ??
    options.find((option) => normalizeSpeech(option.value) === needle) ??
    options.find((option) => normalizeSpeech(option.label).includes(needle)) ??
    options.find((option) => needle.includes(normalizeSpeech(option.label))) ??
    null
  );
}

export function spokenAnswerValue(
  question: IntakeQuestion,
  spoken: string,
  current: IntakeAnswerValue,
): IntakeAnswerValue | null {
  const text = spoken.trim();
  if (!text) return null;

  const kind = resolveQuestionInputKind(question.inputType);
  const options = parseQuestionOptions(question.validationSchema);

  if (kind === "checkbox") {
    if (matchesYes(text)) return true;
    if (matchesNo(text)) return false;
    return null;
  }

  if (kind === "select" || kind === "radio") {
    return matchOption(text, options)?.value ?? null;
  }

  if (kind === "multi_select") {
    const parts = text.split(/,| و | and /i).map((part) => part.trim()).filter(Boolean);
    const matched = parts
      .map((part) => matchOption(part, options)?.value)
      .filter((value): value is string => Boolean(value));
    if (matched.length === 0) {
      const single = matchOption(text, options)?.value;
      return single ? [single] : null;
    }
    const existing = Array.isArray(current) ? current : [];
    return Array.from(new Set([...existing, ...matched]));
  }

  if (kind === "number") {
    const numeric = Number(text.replace(/[^\d.-]/g, ""));
    return Number.isFinite(numeric) ? numeric : text;
  }

  const existing =
    typeof current === "string" || typeof current === "number"
      ? String(current).trim()
      : "";
  return existing ? `${existing} ${text}` : text;
}
