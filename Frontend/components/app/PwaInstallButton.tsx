"use client";

import { useEffect, useState } from "react";
import { DownloadIcon, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/locale-provider";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function PwaInstallButton() {
  const { t } = useI18n();
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [help, setHelp] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone ===
        true;
    const standaloneFrame = window.requestAnimationFrame(() => {
      setInstalled(standalone);
    });

    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch(() => {
        // Keep the manual installation instructions available when registration fails.
      });
    }

    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
      setHelp("");
    };

    window.addEventListener("beforeinstallprompt", handleInstallPrompt);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.cancelAnimationFrame(standaloneFrame);
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  async function install() {
    if (installPrompt) {
      setPending(true);
      try {
        await installPrompt.prompt();
        await installPrompt.userChoice;
      } catch {
        setHelp(t("pwa.browserHelp"));
      } finally {
        setInstallPrompt(null);
        setPending(false);
      }
      return;
    }

    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setHelp(isIos ? t("pwa.iosHelp") : t("pwa.browserHelp"));
  }

  if (installed) return null;

  return (
    <div className="flex w-full flex-col items-center gap-1 md:hidden">
      <Button
        className="min-h-11 cursor-pointer rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-primary"
        disabled={pending}
        onClick={() => void install()}
        size="sm"
        type="button"
        variant="default"
      >
        <DownloadIcon className="size-3.5" />
        {t("pwa.download")}
      </Button>
      {help ? (
        <div role="status" className="flex w-full items-center justify-center gap-1 rounded-md bg-muted px-2 py-1 text-center text-xs text-muted-foreground">
          <span>{help}</span>
          <button
            aria-label="Close"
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
