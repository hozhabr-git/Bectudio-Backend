import "server-only";

import { cookies } from "next/headers";

import {
  ADMIN_LOCALE_COOKIE,
  LOCALE_COOKIE,
  localeDir,
  parseAdminLocale,
  parseLocale,
  type AppLocale,
} from "@/lib/i18n/config";
import type { MessageKey } from "@/lib/i18n/messages";
import { translate } from "@/lib/i18n/translate";

export async function getRequestLocale(): Promise<AppLocale> {
  const jar = await cookies();
  return parseLocale(jar.get(LOCALE_COOKIE)?.value);
}

export async function getAdminRequestLocale(): Promise<AppLocale> {
  const jar = await cookies();
  return parseAdminLocale(jar.get(ADMIN_LOCALE_COOKIE)?.value);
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
