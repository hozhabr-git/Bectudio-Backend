import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("@/features/campaign-studio/actions", () => ({
  deleteCampaignPilotAction: vi.fn(),
}));

import { CampaignPilotList } from "@/features/admin/campaign-studio/components/CampaignPilotList";
import {
  campaignPilotLifecycleStatuses,
  type CampaignPilotListItem,
} from "@/features/admin/campaign-studio/types";
import { deleteCampaignPilotAction } from "@/features/campaign-studio/actions";

const mockedDeleteCampaignPilotAction = vi.mocked(deleteCampaignPilotAction);

const ACTOR_ID = "22222222-2222-4222-8222-222222222222";
const CAMPAIGN_ID = "33333333-3333-4333-8333-333333333333";

function campaign(uploaded: number): CampaignPilotListItem {
  return {
    id: CAMPAIGN_ID,
    name: "Summer Campaign",
    description: null,
    brand: {
      id: "11111111-1111-4111-8111-111111111111",
      name: "Atlas Urban Living QA",
    },
    lifecycleStatus: "DRAFT",
    createdBy: ACTOR_ID,
    createdAt: "2026-07-29T08:00:00.000Z",
    updatedAt: "2026-07-31T08:00:00.000Z",
    progress: {
      uploaded,
      total: 5,
      phaseOneUploaded: Math.min(uploaded, 3),
      phaseOneTotal: 3,
      phaseTwoUploaded: Math.max(0, uploaded - 3),
      phaseTwoTotal: 2,
    },
  };
}

function renderAgencyCard(uploaded: number) {
  return render(
    <CampaignPilotList
      agencyWorkflowActions
      actorProfileId={ACTOR_ID}
      basePath="/campaign-studio"
      campaigns={[campaign(uploaded)]}
    />,
  );
}

describe("Campaign Studio Campaign card", () => {
  it("does not show lifecycle or document-progress metadata", () => {
    renderAgencyCard(0);

    expect(screen.queryByText("Draft")).not.toBeInTheDocument();
    expect(screen.queryByText("Strategy documents")).not.toBeInTheDocument();
    expect(screen.queryByText("0 of 5 uploaded")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("progressbar", { name: "Campaign document progress" }),
    ).not.toBeInTheDocument();
  });

  it("uses the stored Brand name, updated timestamp, and no description fallback", () => {
    renderAgencyCard(1);

    expect(screen.getByText("Client Brand")).toBeInTheDocument();
    expect(screen.getByText("Atlas Urban Living QA")).toBeInTheDocument();
    expect(screen.getByText("Updated Jul 31, 2026")).toBeInTheDocument();
    expect(screen.queryByText(/^Created /)).not.toBeInTheDocument();
    expect(
      screen.queryByText("No Campaign description added."),
    ).not.toBeInTheDocument();
  });

  it("uses the Agency setup action for an incomplete Campaign", () => {
    renderAgencyCard(1);

    expect(screen.getByRole("link", { name: /Continue Setup/ })).toHaveAttribute(
      "href",
      `/campaign-studio/${CAMPAIGN_ID}`,
    );
  });

  it("uses the Agency open action for a complete Campaign", () => {
    renderAgencyCard(5);

    expect(screen.getByRole("link", { name: /Open Campaign/ })).toHaveAttribute(
      "href",
      `/campaign-studio/${CAMPAIGN_ID}`,
    );
  });

  it("shows Delete Campaign to the creator or a Platform Owner", () => {
    const { rerender } = renderAgencyCard(5);

    expect(
      screen.getByRole("button", { name: "Delete Campaign" }),
    ).toBeInTheDocument();

    rerender(
      <CampaignPilotList
        agencyWorkflowActions
        actorProfileId="44444444-4444-4444-8444-444444444444"
        basePath="/campaign-studio"
        canDeleteAllCampaigns
        campaigns={[campaign(5)]}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Delete Campaign" }),
    ).toBeInTheDocument();

    rerender(
      <CampaignPilotList
        agencyWorkflowActions
        actorProfileId="44444444-4444-4444-8444-444444444444"
        basePath="/campaign-studio"
        campaigns={[campaign(5)]}
      />,
    );

    expect(
      screen.queryByRole("button", { name: "Delete Campaign" }),
    ).not.toBeInTheDocument();
  });

  it("requires confirmation before requesting permanent deletion", async () => {
    const user = userEvent.setup();
    mockedDeleteCampaignPilotAction.mockResolvedValue({
      status: "success",
      message: "Campaign deleted.",
    });
    renderAgencyCard(5);

    const cardDeleteButton = screen.getByRole("button", {
      name: "Delete Campaign",
    });
    expect(cardDeleteButton).not.toHaveClass("text-destructive");

    await user.click(cardDeleteButton);

    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByText(/will be permanently deleted/i),
    ).toBeInTheDocument();
    expect(mockedDeleteCampaignPilotAction).not.toHaveBeenCalled();

    const confirmDeleteButton = within(dialog).getByRole("button", {
      name: "Delete Campaign",
    });
    expect(confirmDeleteButton).toHaveClass("bg-destructive");

    await user.click(confirmDeleteButton);

    await waitFor(() => {
      expect(mockedDeleteCampaignPilotAction).toHaveBeenCalledTimes(1);
    });
    const formData = mockedDeleteCampaignPilotAction.mock.calls[0]?.[0];
    expect(formData).toBeInstanceOf(FormData);
    expect(formData?.get("campaign_id")).toBe(CAMPAIGN_ID);
  });

  it("keeps Operations labels separate from Agency workflow actions", () => {
    render(
      <CampaignPilotList
        basePath="/admin/campaign-studio"
        campaigns={[campaign(1)]}
      />,
    );

    expect(
      screen.getByRole("link", { name: /Open Campaign Workspace/ }),
    ).toHaveAttribute("href", `/admin/campaign-studio/${CAMPAIGN_ID}`);
    expect(
      screen.queryByRole("link", { name: /Continue Setup/ }),
    ).not.toBeInTheDocument();
  });

  it("introduces no future database lifecycle status", () => {
    expect(campaignPilotLifecycleStatuses).toEqual([
      "DRAFT",
      "ACTIVE",
      "ARCHIVED",
    ]);
    expect(campaignPilotLifecycleStatuses).not.toContain("AWAITING_REVIEW");
    expect(campaignPilotLifecycleStatuses).not.toContain("BRAIN_READY");
  });
});
