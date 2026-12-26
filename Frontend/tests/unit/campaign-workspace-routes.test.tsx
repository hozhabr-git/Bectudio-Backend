import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCreativeIdeationWorkspace: vi.fn(),
  getVisualDevelopmentWorkspace: vi.fn(),
  requireCampaignStudioPilotUser: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  redirect: mocks.redirect,
}));

vi.mock("@/components/app/breadcrumb-labels", () => ({
  SetBreadcrumbLabels: ({ labels }: { labels: Record<string, string> }) => (
    <div data-testid="breadcrumbs">{JSON.stringify(labels)}</div>
  ),
}));

vi.mock("@/features/campaign-studio/access", () => ({
  requireCampaignStudioPilotUser: mocks.requireCampaignStudioPilotUser,
}));

vi.mock(
  "@/features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace",
  () => ({
    CreativeIdeationWorkspace: ({ workspace }: { workspace: { campaign: { name: string } } }) => (
      <div data-testid="creative-brief-workspace">{workspace.campaign.name}</div>
    ),
  }),
);

vi.mock("@/features/campaign-studio/creative-ideation/services", () => ({
  getCreativeIdeationWorkspace: mocks.getCreativeIdeationWorkspace,
}));

vi.mock(
  "@/features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace",
  () => ({
    VisualDevelopmentWorkspace: ({ data }: { data: { campaignName: string } }) => (
      <div data-testid="visual-development-workspace">{data.campaignName}</div>
    ),
  }),
);

vi.mock("@/features/campaign-studio/visual-development/ui-services", () => ({
  getVisualDevelopmentWorkspace: mocks.getVisualDevelopmentWorkspace,
}));

import CreativeBriefPage from "@/app/(app)/campaign-studio/[campaignId]/creative-ideation/page";
import VisualDevelopmentPage from "@/app/(app)/campaign-studio/[campaignId]/visual-development/page";

const CAMPAIGN_ID = "33333333-3333-4333-8333-333333333333";

describe("Campaign Studio workspace routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads Creative Brief independently of Visual Development", async () => {
    mocks.getCreativeIdeationWorkspace.mockResolvedValue({
      campaign: { name: "Summer Campaign" },
    });

    render(
      await CreativeBriefPage({
        params: Promise.resolve({ campaignId: CAMPAIGN_ID }),
        searchParams: Promise.resolve({}),
      }),
    );

    expect(mocks.requireCampaignStudioPilotUser).toHaveBeenCalledWith(
      `/campaign-studio/${CAMPAIGN_ID}/creative-ideation`,
    );
    expect(mocks.getCreativeIdeationWorkspace).toHaveBeenCalledWith(CAMPAIGN_ID);
    expect(mocks.getVisualDevelopmentWorkspace).not.toHaveBeenCalled();
    expect(screen.getByTestId("creative-brief-workspace")).toHaveTextContent(
      "Summer Campaign",
    );
    expect(screen.getByTestId("breadcrumbs")).toHaveTextContent(
      `"/campaign-studio/${CAMPAIGN_ID}/creative-ideation":"Creative Brief"`,
    );
  });

  it("redirects the former Visual Development query URL to its standalone route", async () => {
    mocks.redirect.mockImplementationOnce(() => {
      throw new Error("NEXT_REDIRECT");
    });

    await expect(
      CreativeBriefPage({
        params: Promise.resolve({ campaignId: CAMPAIGN_ID }),
        searchParams: Promise.resolve({ workspace: "visual-development" }),
      }),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(mocks.redirect).toHaveBeenCalledWith(
      `/campaign-studio/${CAMPAIGN_ID}/visual-development`,
    );
    expect(mocks.getCreativeIdeationWorkspace).not.toHaveBeenCalled();
    expect(mocks.requireCampaignStudioPilotUser).not.toHaveBeenCalled();
  });

  it("loads Visual Development independently of Creative Brief", async () => {
    mocks.getVisualDevelopmentWorkspace.mockResolvedValue({
      campaignName: "Summer Campaign",
    });

    render(
      await VisualDevelopmentPage({
        params: Promise.resolve({ campaignId: CAMPAIGN_ID }),
      }),
    );

    expect(mocks.requireCampaignStudioPilotUser).toHaveBeenCalledWith(
      `/campaign-studio/${CAMPAIGN_ID}/visual-development`,
    );
    expect(mocks.getVisualDevelopmentWorkspace).toHaveBeenCalledWith(CAMPAIGN_ID);
    expect(mocks.getCreativeIdeationWorkspace).not.toHaveBeenCalled();
    expect(screen.getByTestId("visual-development-workspace")).toHaveTextContent(
      "Summer Campaign",
    );
    expect(screen.getByTestId("breadcrumbs")).toHaveTextContent(
      `"/campaign-studio/${CAMPAIGN_ID}/visual-development":"Visual Development"`,
    );
  });
});
