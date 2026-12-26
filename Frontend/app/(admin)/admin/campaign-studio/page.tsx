import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";

import { CampaignPilotList } from "@/features/admin/campaign-studio/components/CampaignPilotList";
import { listCampaignPilots } from "@/features/admin/campaign-studio/services";
import { requirePlatformOwner } from "@/features/auth/queries";

export const metadata: Metadata = {
  title: "Campaign Studio Operations",
};

export const dynamic = "force-dynamic";

export default async function CampaignStudioPage() {
  await requirePlatformOwner("/admin/campaign-studio");

  const campaigns = await listCampaignPilots();

  return (
    <main className="ds-page-gutter min-h-svh bg-background py-10 text-foreground">
      <section className="mx-auto w-full max-w-6xl space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-sm uppercase tracking-[0.2em] text-muted-foreground">
              Internal operations · Pilot
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-normal">
              Campaign Studio Operations
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              Agencies create Campaigns in the Campaign Studio product surface.
              Use this internal view to monitor Brand scope, document progress,
              and operational Campaign detail.
            </p>
          </div>
          <Button asChild variant="outline"><Link href="/admin/campaign-studio/agents">Agent system prompts</Link></Button>
        </header>

        <CampaignPilotList
          basePath="/admin/campaign-studio"
          campaigns={campaigns}
          emptyDescription="No Campaigns are available for operational monitoring."
        />
      </section>
    </main>
  );
}
