import type { ReactNode } from "react";

import { LanguageSwitcher } from "@/components/app/LanguageSwitcher";

export function AuthShell({
  children,
  languageScope = "app",
}: {
  children: ReactNode;
  languageScope?: "app" | "admin";
}) {
  return (
    <>
      <main className="ds-page-gutter flex min-h-svh flex-col items-center justify-center bg-[radial-gradient(ellipse_at_center,_#edf0f3_38%,_#f9fafb_100%)] py-10 text-foreground">
        <div className="mb-4 flex w-full max-w-sm justify-end">
          <LanguageSwitcher scope={languageScope} />
        </div>
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </>
  );
}
