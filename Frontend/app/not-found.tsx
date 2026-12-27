import Link from "next/link";

import { Button } from "@/components/ui/button";
import { getRequestLocale } from "@/lib/i18n/get-locale";
import { translate } from "@/lib/i18n/translate";

export default async function NotFound() {
  const locale = await getRequestLocale();

  return (
    <main
      className="ds-page-gutter relative flex min-h-svh w-full flex-col items-center justify-center overflow-hidden py-16"
      style={{ background: "var(--bv-bg)", color: "var(--bv-ink)" }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -top-1/3 left-1/2 h-[520px] w-[520px] -translate-x-1/2 rounded-full blur-3xl"
        style={{ background: "var(--bv-brand-glow)", opacity: 0.6 }}
      />

      <section className="relative w-full max-w-lg text-center">
        <div className="mb-8 flex justify-center">
          <span
            className="flex h-12 w-12 items-center justify-center rounded-2xl text-lg font-semibold text-white"
            style={{
              background: "var(--bv-brand-mid)",
              boxShadow: "0 8px 24px var(--bv-brand-glow)",
            }}
          >
            B
          </span>
        </div>

        <p
          className="font-mono text-xs uppercase tracking-[0.28em]"
          style={{ color: "var(--bv-brand-mid)" }}
        >
          {translate(locale, "notFound.code")}
        </p>

        <h1
          className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl"
          style={{ color: "var(--bv-ink)" }}
        >
          {translate(locale, "notFound.title")}
        </h1>

        <p
          className="mx-auto mt-4 max-w-md text-base leading-7"
          style={{ color: "var(--bv-ink-3)" }}
        >
          {translate(locale, "notFound.body")}
        </p>

        <div className="mt-9 flex justify-center">
          <Button asChild size="lg">
            <Link href="/home">{translate(locale, "notFound.home")}</Link>
          </Button>
        </div>
      </section>
    </main>
  );
}
