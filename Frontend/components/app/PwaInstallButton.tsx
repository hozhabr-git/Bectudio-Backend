"use client";

import { useEffect, useState } from "react";
import { DownloadIcon, CheckIcon, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/locale-provider";
import type {} from "@/lib/pwa-install";

export function PwaInstallButton() {
  const { t } = useI18n();
  const [installed, setInstalled] = useState(false);
  const [help, setHelp] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone ===
        true;
    const sync = () => {
      const state = window.__bextudioInstall;
      setInstalled(standalone || !!state?.installed);
      setPending(!!state?.pending);
      if (state?.prompt || state?.installed) setHelp("");
    };
    const standaloneFrame = window.requestAnimationFrame(sync);

    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch(() => {
        // Keep the manual installation instructions available when registration fails.
      });
    }

    window.addEventListener("bextudio:install-change", sync);
    return () => {
      window.cancelAnimationFrame(standaloneFrame);
      window.removeEventListener("bextudio:install-change", sync);
    };
  }, []);

  async function install() {
    const state = window.__bextudioInstall;
    if (state?.pending || state?.installed) return;
    const installPrompt = state?.prompt;
    if (installPrompt) {
      // Consume synchronously: prompt() is single-use, even across buttons.
      state.prompt = null;
      state.pending = true;
      setHelp("");
      window.dispatchEvent(new Event("bextudio:install-change"));
      try {
        await installPrompt.prompt();
        await installPrompt.userChoice;
      } catch {
        setHelp(t("pwa.browserHelp"));
      } finally {
        state.pending = false;
        window.dispatchEvent(new Event("bextudio:install-change"));
      }
      return;
    }

    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setHelp(isIos ? t("pwa.iosHelp") : t("pwa.browserHelp"));
  }

  return (
    <div className="relative flex w-full max-w-sm shrink-0 items-center justify-center md:w-auto">
      <Button
        aria-label={`${t(installed ? "pwa.installed" : "pwa.download")} bextudio`}
        className="min-h-12 w-full cursor-pointer gap-3 rounded-2xl border border-primary/30 bg-primary/10 px-5 text-sm font-semibold text-primary shadow-[0_4px_18px_-6px_rgba(84,46,145,0.3),inset_0_1px_0_rgba(255,255,255,0.8)] backdrop-blur-xl transition-colors hover:border-primary/40 hover:bg-primary/20 focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-80 md:w-auto"
        disabled={pending || installed}
        onClick={() => void install()}
        size="sm"
        type="button"
        variant="default"
      >
        <span className="flex size-7 items-center justify-center rounded-full bg-white/60 shadow-sm" aria-hidden="true">
          {installed ? <CheckIcon className="size-4" /> : <DownloadIcon className="size-4" />}
        </span>
        {t(installed ? "pwa.installed" : "pwa.download")}
        <bdi className="text-xs font-bold" dir="ltr">bextudio</bdi>
      </Button>
      {help ? (
        <div role="status" className="absolute top-full start-1/2 z-50 mt-2 flex w-[min(20rem,90vw)] -translate-x-1/2 items-start gap-3 rounded-2xl border border-primary/15 bg-background/95 p-4 text-start text-sm leading-7 text-foreground shadow-xl backdrop-blur-xl rtl:translate-x-1/2 md:start-0 md:translate-x-0 rtl:md:translate-x-0">
          <span>{help}</span>
          <button
            aria-label={t("pwa.close")}
            className="shrink-0 rounded p-0.5 hover:bg-background"
            onClick={() => setHelp("")}
            type="button"
          >
            <XIcon className="size-3" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
