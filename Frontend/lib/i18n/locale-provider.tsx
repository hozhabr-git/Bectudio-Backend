"use client";

import {
  createContext,
  useContext,
  useMemo,
  type ReactNode,
} from "react";

import {
  defaultLocale,
  localeDir,
  type AppLocale,
} from "@/lib/i18n/config";
import type { MessageKey } from "@/lib/i18n/messages";
import { translate } from "@/lib/i18n/translate";

type LocaleContextValue = {
  locale: AppLocale;
  dir: "rtl" | "ltr";
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

const fallbackLocale: AppLocale = "en";

export function LocaleProvider({
  locale = defaultLocale,
  children,
}: {
  locale?: AppLocale;
  children: ReactNode;
}) {
  const value = useMemo<LocaleContextValue>(
    () => ({
      locale,
      dir: localeDir(locale),
      t: (key, vars) => translate(locale, key, vars),
    }),
    [locale],
  );

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

export function useI18n() {
  const context = useContext(LocaleContext);
  if (context) return context;
  return {
    locale: fallbackLocale,
    dir: localeDir(fallbackLocale),
    t: (key: MessageKey, vars?: Record<string, string | number>) =>
      translate(fallbackLocale, key, vars),
  };
}
