"use server";

import { cookies } from "next/headers";

import {
  ADMIN_LOCALE_COOKIE,
  LOCALE_COOKIE,
  parseAdminLocale,
  parseLocale,
} from "@/lib/i18n/config";

function localeCookieOptions() {
  return {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax" as const,
  };
}

export async function setLocaleAction(locale: string) {
  const next = parseLocale(locale);
  const jar = await cookies();
  jar.set(LOCALE_COOKIE, next, localeCookieOptions());
}

export async function setAdminLocaleAction(locale: string) {
  const next = parseAdminLocale(locale);
  const jar = await cookies();
  jar.set(ADMIN_LOCALE_COOKIE, next, localeCookieOptions());
}
