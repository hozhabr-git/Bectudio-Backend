import Link from "next/link";
import { ArrowRightIcon, FileTextIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DeleteCampaignButton } from "@/features/admin/campaign-studio/components/DeleteCampaignButton";
import { type CampaignPilotListItem } from "@/features/admin/campaign-studio/types";

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(value));
}

export function CampaignPilotList({
  basePath,
  campaigns,
  emptyDescription = "No Campaign workspaces are available yet.",
  agencyWorkflowActions = false,
  actorProfileId,
  canDeleteAllCampaigns = false,
}: {
  basePath: string;
  campaigns: CampaignPilotListItem[];
  emptyDescription?: string;
  agencyWorkflowActions?: boolean;
  actorProfileId?: string;
  canDeleteAllCampaigns?: boolean;
}) {
  if (campaigns.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border px-6 py-12 text-center">
        <FileTextIcon className="mx-auto size-8 text-muted-foreground" />
        <h2 className="mt-4 text-base font-semibold">No Campaigns yet</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          {emptyDescription}
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {campaigns.map((campaign) => {
        const documentsComplete =
          campaign.progress.uploaded >= campaign.progress.total;
        const actionLabel = agencyWorkflowActions
          ? documentsComplete
            ? "Open Campaign"
            : "Continue Setup"
          : "Open Campaign Workspace";

        return (
          <Card className="flex h-full flex-col" key={campaign.id}>
            <CardHeader>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <CardTitle>{campaign.name}</CardTitle>
                  <CardDescription className="mt-2">
                    <span className="block text-xs font-medium text-foreground">
                      Client Brand
                    </span>
                    <span className="mt-0.5 block">{campaign.brand.name}</span>
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="flex-1 space-y-5">
              {campaign.description ? (
                <p className="line-clamp-2 text-sm leading-6 text-muted-foreground">
                  {campaign.description}
                </p>
              ) : null}

              <p className="text-xs text-muted-foreground">
                Updated {formatDate(campaign.updatedAt)}
              </p>
            </CardContent>
            <CardFooter className="justify-between gap-3">
              <Button asChild className="gap-2" variant="outline">
                <Link href={`${basePath}/${campaign.id}`}>
                  {actionLabel}
                  <ArrowRightIcon className="size-4" />
                </Link>
              </Button>
              {canDeleteAllCampaigns || actorProfileId === campaign.createdBy ? (
                <DeleteCampaignButton
                  campaignId={campaign.id}
                  campaignName={campaign.name}
                />
              ) : null}
            </CardFooter>
          </Card>
        );
      })}
    </div>
  );
}
