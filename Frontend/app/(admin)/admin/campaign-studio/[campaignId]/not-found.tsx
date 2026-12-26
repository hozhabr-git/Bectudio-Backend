import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function CampaignWorkspaceNotFound() {
  return (
    <main className="ds-page-gutter min-h-svh bg-background py-16 text-foreground">
      <section className="mx-auto max-w-xl rounded-lg border border-dashed border-border px-6 py-12 text-center">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">
          Campaign Studio Pilot
        </p>
        <h1 className="mt-3 text-2xl font-semibold">Campaign not found</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          The Campaign reference is unknown or its Client Brand relationship
          could not be verified.
        </p>
        <Button asChild className="mt-6">
          <Link href="/admin/campaign-studio">
            Back to Campaign Studio
          </Link>
        </Button>
      </section>
    </main>
  );
}
