export const LOCALE_COOKIE = "bextudio_locale";
export const ADMIN_LOCALE_COOKIE = "bextudio_admin_locale";
export const supportedLocales = ["fa", "en"] as const;
export type AppLocale = (typeof supportedLocales)[number];
export const defaultLocale: AppLocale = "fa";
export const defaultAdminLocale: AppLocale = "en";

export function isAppLocale(value: string | null | undefined): value is AppLocale {
  return value === "fa" || value === "en";
}

export function parseLocale(value: string | null | undefined): AppLocale {
  return isAppLocale(value) ? value : defaultLocale;
}

export function parseAdminLocale(value: string | null | undefined): AppLocale {
  return isAppLocale(value) ? value : defaultAdminLocale;
}

export function localeDir(locale: AppLocale): "rtl" | "ltr" {
  return locale === "fa" ? "rtl" : "ltr";
}

export function localeSpeechTag(locale: AppLocale): string {
  return locale === "fa" ? "fa-IR" : "en-US";
}

export function localeAcceptLanguage(locale: AppLocale): string {
  return locale === "fa" ? "fa-IR,fa;q=0.9,en;q=0.4" : "en-US,en;q=0.9,fa;q=0.4";
}
