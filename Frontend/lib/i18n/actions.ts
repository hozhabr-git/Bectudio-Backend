"use server";

import { cookies } from "next/headers";

import { LOCALE_COOKIE, parseLocale } from "@/lib/i18n/config";

export async function setLocaleAction(locale: string) {
  const next = parseLocale(locale);
  const jar = await cookies();
  jar.set(LOCALE_COOKIE, next, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
}
