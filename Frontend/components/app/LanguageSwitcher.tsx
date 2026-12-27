"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { Button } from "@/components/ui/button";
import {
  setAdminLocaleAction,
  setLocaleAction,
} from "@/lib/i18n/actions";
import { useI18n } from "@/lib/i18n/locale-provider";
import { cn } from "@/lib/utils";

export function LanguageSwitcher({
  className,
  scope = "app",
}: {
  className?: string;
  scope?: "app" | "admin";
}) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function choose(next: "fa" | "en") {
    if (next === locale || pending) return;
    startTransition(async () => {
      await (scope === "admin"
        ? setAdminLocaleAction(next)
        : setLocaleAction(next));
      router.refresh();
    });
  }

  return (
    <div
      aria-label={t("nav.language")}
      className={cn("flex items-center gap-1", className)}
      role="group"
    >
      <Button
        aria-pressed={locale === "fa"}
        className="h-8 px-2 text-xs"
        disabled={pending}
        onClick={() => choose("fa")}
        type="button"
        variant={locale === "fa" ? "secondary" : "ghost"}
      >
        {t("nav.persian")}
      </Button>
      <Button
        aria-pressed={locale === "en"}
        className="h-8 px-2 text-xs"
        disabled={pending}
        onClick={() => choose("en")}
        type="button"
        variant={locale === "en" ? "secondary" : "ghost"}
      >
        {t("nav.english")}
      </Button>
    </div>
  );
}
