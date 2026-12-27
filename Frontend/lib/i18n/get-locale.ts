import "server-only";

import { cookies } from "next/headers";

import {
  LOCALE_COOKIE,
  localeDir,
  parseLocale,
  type AppLocale,
} from "@/lib/i18n/config";
import type { MessageKey } from "@/lib/i18n/messages";
import { translate } from "@/lib/i18n/translate";

export async function getRequestLocale(): Promise<AppLocale> {
  const jar = await cookies();
  return parseLocale(jar.get(LOCALE_COOKIE)?.value);
}

export async function getRequestDirection() {
  return localeDir(await getRequestLocale());
}

export async function getI18n() {
  const locale = await getRequestLocale();
  return {
    locale,
    dir: localeDir(locale),
    t: (key: MessageKey, vars?: Record<string, string | number>) =>
      translate(locale, key, vars),
  };
}
