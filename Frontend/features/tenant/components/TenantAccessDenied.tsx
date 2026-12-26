import { Button } from "@/components/ui/button";
import { SignOutForm } from "@/features/auth/components/SignOutForm";
import { tenantHostLabel } from "@/features/tenant/host";

export function TenantAccessDenied({ slug }: { slug: string }) {
  const host = tenantHostLabel(slug);

  return (
    <main className="ds-page-gutter flex min-h-svh items-center bg-background py-16 text-foreground">
      <section className="mx-auto w-full max-w-lg space-y-4">
        <p className="font-mono text-sm uppercase tracking-[0.2em] text-muted-foreground">
          {host}
        </p>
        <h1 className="text-3xl font-semibold tracking-normal">
          This project is for {slug}
        </h1>
        <p className="text-sm leading-6 text-muted-foreground">
          Sign in with the username and password for this brand. That account
          opens this project on the general skill. Other brands stay on their own hosts.
        </p>
        <SignOutForm>
          <Button type="submit" variant="outline">
            Sign out
          </Button>
        </SignOutForm>
      </section>
    </main>
  );
}
