import Link from "next/link";

import { PageShell } from "@/components/ds/PageShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ROUTES } from "@/lib/routes";

export default function CampaignWorkspaceNotFound() {
  return (
    <PageShell
      maxWidth="4xl"
      subtitle="The requested Campaign workspace is unavailable."
      title="Campaign not found"
    >
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-start gap-5 py-10">
          <p className="max-w-xl text-sm leading-6 text-muted-foreground">
            The Campaign reference is unknown or its Client Brand relationship
            could not be verified.
          </p>
          <Button asChild>
            <Link href={ROUTES.campaignStudio}>Back to Campaign Studio</Link>
          </Button>
        </CardContent>
      </Card>
    </PageShell>
  );
}
