import Link from "next/link";
import {
  ArrowLeftIcon,
  BrainCircuitIcon,
  FileTextIcon,
  LightbulbIcon,
  PresentationIcon,
  ScanSearchIcon,
} from "lucide-react";

import { PageShell } from "@/components/ds/PageShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress-bar";
import { cn } from "@/lib/utils";
import {
  campaignPilotLifecycleLabel,
  campaignWorkspaceTabs,
  type CampaignPilotDocumentSlotPresentation,
  type CampaignPilotWorkspaceData,
  type CampaignWorkspaceTab,
} from "@/features/admin/campaign-studio/types";

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(value));
}

function ProgressCard({
  title,
  uploaded,
  total,
  action,
}: {
  title: string;
  uploaded: number;
  total: number;
  action: string;
}) {
  const percent = Math.round((uploaded / total) * 100);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{action}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <ProgressBar color="green-soft" value={percent} />
        <p className="text-xs text-muted-foreground">
          {uploaded} of {total} documents uploaded
        </p>
      </CardContent>
    </Card>
  );
}

function Overview({ workspace }: { workspace: CampaignPilotWorkspaceData }) {
  return (
    <div className="space-y-6" data-testid="campaign-overview">
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Campaign brief</CardTitle>
            <CardDescription>
              Keep the team oriented around the approved Campaign foundation.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                Campaign
              </p>
              <p className="mt-1 font-medium">{workspace.campaign.name}</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                Client Brand
              </p>
              <p className="mt-1 font-medium">{workspace.brand.name}</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                Lifecycle
              </p>
              <p className="mt-1 font-medium">
                {campaignPilotLifecycleLabel(
                  workspace.campaign.lifecycleStatus,
                )}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                Created
              </p>
              <p className="mt-1 font-medium">
                {formatDate(workspace.campaign.createdAt)}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Working description</CardTitle>
            <CardDescription>
              Use this context while preparing the strategy documents.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm leading-6 text-muted-foreground">
              {workspace.campaign.description ??
                "No description has been added. Use the Campaign name and Client Brand as the working context."}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <ProgressCard
          action="Upload all five current strategy documents."
          title="Five-document progress"
          total={workspace.progress.total}
          uploaded={workspace.progress.uploaded}
        />
        <ProgressCard
          action="Add the three reference documents; approval is not required."
          title="Phase 1 progress"
          total={workspace.progress.phaseOneTotal}
          uploaded={workspace.progress.phaseOneUploaded}
        />
        <ProgressCard
          action="Add Campaign Strategy and Media Plan for review and approval."
          title="Phase 2 progress"
          total={workspace.progress.phaseTwoTotal}
          uploaded={workspace.progress.phaseTwoUploaded}
        />
      </div>
    </div>
  );
}

function DocumentSlot({
  document,
}: {
  document: CampaignPilotDocumentSlotPresentation;
}) {
  return (
    <Card data-document-type={document.type}>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="text-base">{document.title}</CardTitle>
            <CardDescription className="mt-1">
              Phase {document.phase} · {document.requirementLabel}
            </CardDescription>
          </div>
          <Badge variant="outline">
            {document.hasCurrentVersion ? "Uploaded" : "Not uploaded"}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-lg border border-dashed border-border p-3">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Versions
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {document.hasCurrentVersion
              ? "Current version available"
              : "No versions yet"}
          </p>
        </div>
        <Button disabled size="sm" type="button" variant="outline">
          Upload PDF · next step
        </Button>
      </CardContent>
    </Card>
  );
}

function StrategyDocuments({
  documents,
}: {
  documents: CampaignPilotDocumentSlotPresentation[];
}) {
  const phaseOne = documents.filter((document) => document.phase === 1);
  const phaseTwo = documents.filter((document) => document.phase === 2);

  return (
    <div className="space-y-8" data-testid="strategy-document-slots">
      <section className="space-y-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-muted-foreground">
            Phase 1 · Reference Documents
          </p>
          <h2 className="mt-2 text-xl font-semibold">
            Build the reference set
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Upload three PDF reference documents. Approval is not required.
          </p>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          {phaseOne.map((document) => (
            <DocumentSlot document={document} key={document.id} />
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-muted-foreground">
            Phase 2 · Reviewed Documents
          </p>
          <h2 className="mt-2 text-xl font-semibold">
            Prepare reviewed strategy
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Upload two PDF documents. Review and approval are required.
          </p>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          {phaseTwo.map((document) => (
            <DocumentSlot document={document} key={document.id} />
          ))}
        </div>
      </section>
    </div>
  );
}

function InactivePlaceholder({
  title,
  subtitle,
  detail,
  icon: Icon,
}: {
  title: string;
  subtitle: string;
  detail: string;
  icon: typeof BrainCircuitIcon;
}) {
  return (
    <Card className="border-dashed">
      <CardHeader>
        <Icon className="size-8 text-muted-foreground" />
        <CardTitle className="pt-3">{title}</CardTitle>
        <CardDescription>{subtitle}</CardDescription>
      </CardHeader>
      <CardContent>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
          {detail}
        </p>
        <Badge className="mt-4" variant="outline">
          Inactive in this Pilot step
        </Badge>
      </CardContent>
    </Card>
  );
}

function ActiveTabContent({
  activeTab,
  workspace,
}: {
  activeTab: CampaignWorkspaceTab;
  workspace: CampaignPilotWorkspaceData;
}) {
  switch (activeTab) {
    case "overview":
      return <Overview workspace={workspace} />;
    case "strategy-documents":
      return <StrategyDocuments documents={workspace.documents} />;
    case "campaign-brain":
      return (
        <InactivePlaceholder
          detail="Campaign Brain requires all five current strategy documents. Campaign Strategy and Media Plan must be approved. A Bextudio Admin will manually trigger Build in a later step; there is no Build action yet."
          icon={BrainCircuitIcon}
          subtitle="Prepare the approved strategy source set before building."
          title="Campaign Brain"
        />
      );
    case "creative-ideation-copilot":
      return (
        <InactivePlaceholder
          detail="This Agent remains unavailable until Campaign Brain is ready."
          icon={LightbulbIcon}
          subtitle="Create and develop campaign creative directions."
          title="Creative Strategy"
        />
      );
    case "creative-alignment-reviewer":
      return (
        <InactivePlaceholder
          detail="This Agent remains unavailable until Campaign Brain is ready."
          icon={ScanSearchIcon}
          subtitle="Review ideas against the Campaign Brain."
          title="Creative Alignment Reviewer"
        />
      );
    default:
      if (workspace.proposalBuilderReady) {
        return (
          <Card>
            <CardHeader>
              <PresentationIcon className="size-8 text-emerald-600" />
              <CardTitle className="pt-3">Creative Development</CardTitle>
              <CardDescription>
                The approved Section 5.5 visual system is ready for Proposal.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Badge
                className="border-emerald-200 bg-emerald-50 text-emerald-800"
                variant="outline"
              >
                Active · Visual system approved
              </Badge>
              <p className="mt-4 max-w-2xl text-sm leading-6 text-muted-foreground">
                Proposal generation will use the approved Campaign knowledge,
                Approved Strategy, Visual Language, Key Visuals, Moodboard,
                and executive-team submissions.
              </p>
            </CardContent>
          </Card>
        );
      }
      return (
        <InactivePlaceholder
          detail="The Asset Workspace will be added in a later step. No Proposal generation is available yet."
          icon={PresentationIcon}
          subtitle="Turn an approved creative direction and approved assets into a campaign proposal."
          title="Creative Development"
        />
      );
  }
}

export function CampaignWorkspace({
  activeTab,
  basePath,
  dashboardShell = false,
  workspace,
}: {
  activeTab: CampaignWorkspaceTab;
  basePath: string;
  dashboardShell?: boolean;
  workspace: CampaignPilotWorkspaceData;
}) {
  const tabNavigation = (
    <nav
      aria-label="Campaign workspace"
      className="flex gap-2 overflow-x-auto border-b border-border pb-3"
    >
      {campaignWorkspaceTabs.map((tab) => (
        <Button
          asChild
          className={cn("shrink-0", activeTab === tab.key && "shadow-sm")}
          key={tab.key}
          size="sm"
          variant={activeTab === tab.key ? "default" : "ghost"}
        >
          <Link href={`${basePath}/${workspace.campaign.id}?tab=${tab.key}`}>
            {tab.label}
          </Link>
        </Button>
      ))}
    </nav>
  );
  const activeTabContent = (
    <ActiveTabContent activeTab={activeTab} workspace={workspace} />
  );

  if (dashboardShell) {
    return (
      <PageShell
        actions={
          <div className="flex items-center">
            <Button asChild size="sm" variant="outline">
              <Link href={basePath}>
                <ArrowLeftIcon className="size-4" />
                All Campaigns
              </Link>
            </Button>
          </div>
        }
        eyebrow="Campaign Studio · Pilot"
        maxWidth="6xl"
        subtitle={`Client Brand · ${workspace.brand.name}`}
        title={workspace.campaign.name}
      >
        {tabNavigation}
        {activeTabContent}
      </PageShell>
    );
  }

  return (
    <main className="ds-page-gutter min-h-svh bg-background py-10 text-foreground">
      <section className="mx-auto w-full max-w-6xl space-y-8">
        <header className="space-y-5">
          <Button asChild size="sm" variant="ghost">
            <Link href={basePath}>
              <ArrowLeftIcon className="size-4" />
              Back to Campaign Studio
            </Link>
          </Button>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge>Pilot</Badge>
                <Badge variant="outline">
                  {campaignPilotLifecycleLabel(
                    workspace.campaign.lifecycleStatus,
                  )}
                </Badge>
              </div>
              <h1 className="mt-3 text-3xl font-semibold tracking-normal">
                {workspace.campaign.name}
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Client Brand · {workspace.brand.name}
              </p>
            </div>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <FileTextIcon className="size-4" />
              {workspace.progress.uploaded} / {workspace.progress.total}{" "}
              documents
            </div>
          </div>
        </header>

        {tabNavigation}
        {activeTabContent}
      </section>
    </main>
  );
}
