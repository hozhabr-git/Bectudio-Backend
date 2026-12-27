import type { AppLocale } from "@/lib/i18n/config";
import { messages, type MessageKey } from "@/lib/i18n/messages";

export function translate(
  locale: AppLocale,
  key: MessageKey,
  vars?: Record<string, string | number>,
) {
  let value: string = messages[locale][key] ?? messages.en[key] ?? key;
  if (vars) {
    for (const [name, replacement] of Object.entries(vars)) {
      value = value.replaceAll(`{${name}}`, String(replacement));
    }
  }
  return value;
}
