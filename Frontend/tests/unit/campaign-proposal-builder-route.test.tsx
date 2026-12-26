import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  ensureWorkflow: vi.fn(),
  getExecutionAssetsWorkspace: vi.fn(),
  getProposalWorkflow: vi.fn(),
  requireCampaignStudioPilotUser: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("@/components/app/breadcrumb-labels", () => ({
  SetBreadcrumbLabels: ({ labels }: { labels: Record<string, string> }) => (
    <div data-testid="breadcrumbs">{JSON.stringify(labels)}</div>
  ),
}));

vi.mock("@/features/campaign-studio/access", () => ({
  requireCampaignStudioPilotUser: mocks.requireCampaignStudioPilotUser,
}));

vi.mock("@/features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace", () => ({
  ProposalBuilderWorkspace: ({ data }: { data: { campaignName: string } }) => (
    <div data-testid="proposal-builder-workspace">{data.campaignName}</div>
  ),
}));

vi.mock("@/features/campaign-studio/proposal-builder/execution-assets-ui-services", () => ({
  getExecutionAssetsWorkspace: mocks.getExecutionAssetsWorkspace,
}));

vi.mock("@/features/campaign-studio/proposal-builder/proposal-workflow", () => ({
  ensureWorkflow: mocks.ensureWorkflow,
  getProposalWorkflow: mocks.getProposalWorkflow,
}));

import CampaignProposalBuilderPage from "@/app/(app)/campaign-studio/[campaignId]/proposal-builder/page";

const CAMPAIGN_ID = "33333333-3333-4333-8333-333333333333";

describe("Campaign Proposal Builder route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getProposalWorkflow.mockResolvedValue(null);
  });

  it("uses the existing workspace with the Campaign Studio access and breadcrumb contracts", async () => {
    mocks.getExecutionAssetsWorkspace.mockResolvedValue({
      campaignName: "Summer Campaign",
    });

    render(
      await CampaignProposalBuilderPage({
        params: Promise.resolve({ campaignId: CAMPAIGN_ID }),
      }),
    );

    expect(mocks.requireCampaignStudioPilotUser).toHaveBeenCalledWith(
      `/campaign-studio/${CAMPAIGN_ID}/proposal-builder`,
    );
    expect(mocks.getExecutionAssetsWorkspace).toHaveBeenCalledWith(CAMPAIGN_ID);
    expect(mocks.ensureWorkflow).toHaveBeenCalledWith(CAMPAIGN_ID);
    expect(mocks.getProposalWorkflow).toHaveBeenCalledWith(CAMPAIGN_ID);
    expect(mocks.ensureWorkflow.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.getProposalWorkflow.mock.invocationCallOrder[0],
    );
    expect(screen.getByTestId("proposal-builder-workspace")).toHaveTextContent(
      "Summer Campaign",
    );
    expect(screen.getByTestId("breadcrumbs")).toHaveTextContent(
      `"/campaign-studio/${CAMPAIGN_ID}":"Summer Campaign"`,
    );
    expect(screen.getByTestId("breadcrumbs")).toHaveTextContent(
      `"/campaign-studio/${CAMPAIGN_ID}/proposal-builder":"Creative Development"`,
    );
  });

  it("uses notFound when the Campaign Proposal workspace does not exist", async () => {
    mocks.getExecutionAssetsWorkspace.mockResolvedValue(null);

    await expect(
      CampaignProposalBuilderPage({
        params: Promise.resolve({ campaignId: CAMPAIGN_ID }),
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mocks.ensureWorkflow).not.toHaveBeenCalled();
    expect(mocks.getProposalWorkflow).not.toHaveBeenCalled();
  });
});
