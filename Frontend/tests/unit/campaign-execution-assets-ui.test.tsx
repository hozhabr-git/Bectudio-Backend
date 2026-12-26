import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ProposalBuilderWorkspace } from "@/features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace";
import type { ExecutionAssetsWorkspaceData } from "@/features/campaign-studio/proposal-builder/execution-assets-ui-types";
import type { ProposalWorkflowData } from "@/features/campaign-studio/proposal-builder/proposal-workflow";

vi.mock(
  "@/features/campaign-studio/proposal-builder/components/ProposalWorkflowWorkspace",
  () => ({
    ProposalWorkflowWorkspace: ({ data }: { data: ProposalWorkflowData }) => (
      <div data-testid="current-proposal-workflow">{data.campaignName}</div>
    ),
  }),
);

const data = {
  campaignId: "29342684-79dc-4072-a3ed-a218a7c65454",
  campaignName: "Campaign",
  brandName: "Bextudio",
  assetTypes: [],
  enabledAssetTypeKeys: [],
  revisionWorkflow: { state: "READY" },
  gate: { state: "READY", message: "Campaign knowledge is current." },
  assets: [],
  assetGroups: [],
} as ExecutionAssetsWorkspaceData;

const workflow = {
  campaignId: data.campaignId,
  campaignName: data.campaignName,
  brandName: data.brandName,
  workflowId: "44444444-4444-4444-8444-444444444444",
  outputLocale: "en-US",
  textDirection: "ltr",
  status: "TRACKS",
  architectureVersion: 0,
  architectureFrozen: false,
  tracks: [],
  slides: [],
  brandLogoUrl: null,
  kanoonLogoUrl: null,
  visualReady: false,
  message: null,
} as ProposalWorkflowData;

describe("Campaign Proposal Builder workspace", () => {
  it("keeps the current Campaign Proposal identity visible", () => {
    render(<ProposalBuilderWorkspace data={data} />);

    expect(
      screen.getByRole("heading", { name: "Campaign Proposal Builder" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Campaign Proposal · Bextudio")).toBeInTheDocument();
    expect(screen.queryByTestId("current-proposal-workflow")).not.toBeInTheDocument();
  });

  it("renders the current Proposal Workflow instead of the retired legacy Asset UI", () => {
    render(<ProposalBuilderWorkspace data={data} workflow={workflow} />);

    expect(screen.getByTestId("current-proposal-workflow")).toHaveTextContent(
      "Campaign",
    );
    expect(screen.queryByRole("tab", { name: "Build" })).not.toBeInTheDocument();
    expect(screen.queryByText("Creative Asset catalog is unavailable")).not.toBeInTheDocument();
  });
});
