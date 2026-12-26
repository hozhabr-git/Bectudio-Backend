import { InactiveAppState } from "@/components/app/InactiveAppState";
import { Button } from "@/components/ui/button";
import { SignOutForm } from "@/features/auth/components/SignOutForm";

function SignOutButton() {
  return (
    <SignOutForm>
      <Button type="submit" variant="outline">
        Sign out
      </Button>
    </SignOutForm>
  );
}

export function BrandAccessKeyPrompt({
  assignedBrain,
  email,
  initialRawKey = "",
}: {
  assignedBrain?: string | null;
  email: string;
  initialRawKey?: string;
}) {
  return (
    <main className="ds-page-gutter min-h-svh bg-background py-10 text-foreground">
      <section className="mx-auto w-full max-w-4xl space-y-6">
        <div>
          <p className="font-mono text-sm uppercase tracking-[0.2em] text-muted-foreground">
            Identity verified
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-normal">
            Integrated Brand Brain
          </h1>
        </div>
        <InactiveAppState
          assignedBrain={assignedBrain}
          email={email}
          initialRawKey={initialRawKey}
          signOutAction={<SignOutButton />}
        />
      </section>
    </main>
  );
}
