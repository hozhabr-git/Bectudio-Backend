import { InactiveAppState } from "@/components/app/InactiveAppState";
import { Button } from "@/components/ui/button";
import { SignOutForm } from "@/features/auth/components/SignOutForm";
import { getI18n } from "@/lib/i18n/get-locale";

export async function BrandAccessKeyPrompt({
  assignedBrain,
  email,
  initialRawKey = "",
}: {
  assignedBrain?: string | null;
  email: string;
  initialRawKey?: string;
}) {
  const { t } = await getI18n();

  return (
    <main className="ds-page-gutter min-h-svh bg-background py-10 text-foreground">
      <section className="mx-auto w-full max-w-4xl space-y-6">
        <div>
          <p className="font-mono text-sm uppercase tracking-[0.2em] text-muted-foreground">
            {t("inactive.identityVerified")}
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-normal">
            {t("brain.eyebrow")}
          </h1>
        </div>
        <InactiveAppState
          assignedBrain={assignedBrain}
          email={email}
          initialRawKey={initialRawKey}
          signOutAction={
            <SignOutForm>
              <Button type="submit" variant="outline">
                {t("common.signOut")}
              </Button>
            </SignOutForm>
          }
        />
      </section>
    </main>
  );
}
