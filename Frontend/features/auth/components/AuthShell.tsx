import type { ReactNode } from "react";

import { LanguageSwitcher } from "@/components/app/LanguageSwitcher";
import { PwaInstallButton } from "@/components/app/PwaInstallButton";

export function AuthShell({
  children,
  languageScope = "app",
}: {
  children: ReactNode;
  languageScope?: "app" | "admin";
}) {
  return (
    <>
      {/* Mobile installation is provided by the root layout on every page. */}
      <header
        data-pwa-auth-banner
        className="relative z-40 hidden w-full justify-center border-b border-primary/15 bg-background/90 px-4 py-3 backdrop-blur-xl md:flex"
      >
        <PwaInstallButton />
      </header>
      <main className="ds-page-gutter flex min-h-svh flex-col items-center justify-center bg-[radial-gradient(ellipse_at_center,_#edf0f3_38%,_#f9fafb_100%)] py-10 text-foreground">
        <div className="mb-4 flex w-full max-w-sm justify-end">
          <LanguageSwitcher scope={languageScope} />
        </div>
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </>
  );
}
