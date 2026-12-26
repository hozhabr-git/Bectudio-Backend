import { readFileSync } from "node:fs";
import path from "node:path";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/auth/queries", () => ({
  requirePlatformOwner: vi.fn(),
}));
vi.mock("@/features/admin/campaign-studio/services", () => ({
  listCampaignPilots: vi.fn(),
  listCampaignPilotBrands: vi.fn(),
  getCampaignPilotById: vi.fn(),
}));
vi.mock("@/features/campaign-studio/actions", () => ({
  createCampaignPilotAction: vi.fn(),
}));
vi.mock("next/navigation", async () => {
  const actual = await vi.importActual<typeof import("next/navigation")>(
    "next/navigation",
  );
  return {
    ...actual,
    notFound: vi.fn(() => {
      throw new Error("NEXT_NOT_FOUND");
    }),
  };
});

import { notFound } from "next/navigation";

import CampaignStudioPage from "@/app/(admin)/admin/campaign-studio/page";
import CampaignWorkspacePage from "@/app/(admin)/admin/campaign-studio/[campaignId]/page";
import { CreateCampaignDialog } from "@/features/admin/campaign-studio/components/CreateCampaignDialog";
import { CampaignWorkspace } from "@/features/admin/campaign-studio/components/CampaignWorkspace";
import {
  getCampaignPilotById,
  listCampaignPilotBrands,
  listCampaignPilots,
} from "@/features/admin/campaign-studio/services";
import {
  campaignPilotDocumentSlots,
  type CampaignPilotWorkspaceData,
} from "@/features/admin/campaign-studio/types";
import { requirePlatformOwner } from "@/features/auth/queries";

const mockedGetCampaignPilotById = vi.mocked(getCampaignPilotById);
const mockedListCampaignPilotBrands = vi.mocked(listCampaignPilotBrands);
const mockedListCampaignPilots = vi.mocked(listCampaignPilots);
const mockedNotFound = vi.mocked(notFound);
const mockedRequirePlatformOwner = vi.mocked(requirePlatformOwner);

const BRAND_ID = "11111111-1111-4111-8111-111111111111";
const ACTOR_ID = "22222222-2222-4222-8222-222222222222";
const CAMPAIGN_ID = "33333333-3333-4333-8333-333333333333";

const workspace: CampaignPilotWorkspaceData = {
  campaign: {
    id: CAMPAIGN_ID,
    brandId: BRAND_ID,
    name: "Launch Campaign",
    description: "A focused Pilot Campaign.",
    lifecycleStatus: "DRAFT",
    createdBy: ACTOR_ID,
    createdAt: "2026-07-29T08:00:00.000Z",
    updatedAt: "2026-07-29T08:00:00.000Z",
  },
  brand: { id: BRAND_ID, name: "Bextudio" },
  documents: campaignPilotDocumentSlots.map((slot, index) => ({
    id: `document-${index + 1}`,
    type: slot.type,
    title: slot.title,
    phase: slot.phase,
    phaseLabel: slot.phaseLabel,
    requirementLabel: slot.requirementLabel,
    approvalRequired: slot.approvalRequired,
    hasCurrentVersion: false,
  })),
  progress: {
    uploaded: 0,
    total: 5,
    phaseOneUploaded: 0,
    phaseOneTotal: 3,
    phaseTwoUploaded: 0,
    phaseTwoTotal: 2,
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  mockedRequirePlatformOwner.mockResolvedValue({
    user: { id: "auth-owner", email: "owner@example.com" },
    profile: {
      id: ACTOR_ID,
      auth_user_id: "auth-owner",
      email: "owner@example.com",
      full_name: null,
      global_role: "PLATFORM_OWNER",
    },
  } as never);
  mockedListCampaignPilots.mockResolvedValue([]);
  mockedListCampaignPilotBrands.mockResolvedValue([
    { id: BRAND_ID, name: "Bextudio" },
  ]);
  mockedGetCampaignPilotById.mockResolvedValue(workspace);
});

describe("Campaign Studio routes", () => {
  it("keeps the admin Campaign list behind PLATFORM_OWNER", async () => {
    await CampaignStudioPage();

    expect(mockedRequirePlatformOwner).toHaveBeenCalledWith(
      "/admin/campaign-studio",
    );
    expect(mockedListCampaignPilots).toHaveBeenCalledTimes(1);
    expect(mockedListCampaignPilotBrands).not.toHaveBeenCalled();
  });

  it("requires PLATFORM_OWNER before loading a Campaign Workspace", async () => {
    await CampaignWorkspacePage({
      params: Promise.resolve({ campaignId: CAMPAIGN_ID }),
      searchParams: Promise.resolve({ tab: "overview" }),
    });

    expect(mockedRequirePlatformOwner).toHaveBeenCalledWith(
      "/admin/campaign-studio",
    );
    expect(mockedGetCampaignPilotById).toHaveBeenCalledWith(CAMPAIGN_ID);
  });

  it("rejects an unknown Campaign ID", async () => {
    mockedGetCampaignPilotById.mockResolvedValue(null);

    await expect(
      CampaignWorkspacePage({
        params: Promise.resolve({ campaignId: CAMPAIGN_ID }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mockedNotFound).toHaveBeenCalledTimes(1);
  });
});

describe("Campaign Studio UI contracts", () => {
  it("renders a create form with exactly the approved product fields", async () => {
    const user = userEvent.setup();
    render(
      <CreateCampaignDialog
        brands={[{ id: BRAND_ID, name: "Bextudio" }]}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: "New Campaign" }),
    );

    expect(screen.getByLabelText("Client Brand")).toBeInTheDocument();
    expect(screen.getByLabelText("Campaign Name")).toBeInTheDocument();
    expect(screen.getByLabelText(/Description/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Start Date/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/End Date/i)).not.toBeInTheDocument();
  });

  it("clears pointer focus after closing while preserving keyboard focus", async () => {
    const user = userEvent.setup();
    render(
      <CreateCampaignDialog
        brands={[{ id: BRAND_ID, name: "Bextudio" }]}
      />,
    );

    const trigger = screen.getByRole("button", { name: "New Campaign" });

    await user.click(trigger);
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(trigger).not.toHaveFocus();

    trigger.focus();
    await user.keyboard("{Enter}");
    await user.keyboard("{Escape}");
    expect(trigger).toHaveFocus();
  });

  it("renders five slots grouped into three Phase 1 and two Phase 2 documents", () => {
    render(
      <CampaignWorkspace
        activeTab="strategy-documents"
        basePath="/campaign-studio"
        workspace={workspace}
      />,
    );

    expect(
      document.querySelectorAll("[data-document-type]"),
    ).toHaveLength(5);
    expect(
      workspace.documents.filter((document) => document.phase === 1),
    ).toHaveLength(3);
    expect(
      workspace.documents.filter((document) => document.phase === 2),
    ).toHaveLength(2);
    expect(screen.getAllByText("Not uploaded")).toHaveLength(5);
    expect(
      screen.getAllByRole("button", { name: "Upload PDF · next step" }),
    ).toHaveLength(5);
    for (const button of screen.getAllByRole("button", {
      name: "Upload PDF · next step",
    })) {
      expect(button).toBeDisabled();
    }
  });

  it("uses the approved Agent names and does not expose AI mutations", () => {
    const { rerender } = render(
      <CampaignWorkspace
        activeTab="campaign-brain"
        basePath="/campaign-studio"
        workspace={workspace}
      />,
    );
    expect(screen.getAllByText("Campaign Brain")).toHaveLength(2);
    expect(
      screen.queryByRole("button", { name: /Build/i }),
    ).not.toBeInTheDocument();

    rerender(
      <CampaignWorkspace
        activeTab="creative-ideation-copilot"
        basePath="/campaign-studio"
        workspace={workspace}
      />,
    );
    expect(screen.getAllByText("Creative Strategy")).toHaveLength(2);
    expect(
      screen.getByText("Create and develop campaign creative directions."),
    ).toBeInTheDocument();

    rerender(
      <CampaignWorkspace
        activeTab="creative-alignment-reviewer"
        basePath="/campaign-studio"
        workspace={workspace}
      />,
    );
    expect(screen.getAllByText("Creative Alignment Reviewer")).toHaveLength(2);
    expect(
      screen.getByText("Review ideas against the Campaign Brain."),
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("link", { name: "Campaign Proposal Builder" }),
    ).not.toBeInTheDocument();
  });

  it("introduces no Campaign scheduling or Agency assignment surface", () => {
    const root = process.cwd();
    const files = [
      "features/admin/campaign-studio/types.ts",
      "features/admin/campaign-studio/services.ts",
      "features/campaign-studio/actions.ts",
      "features/campaign-studio/access.ts",
      "features/admin/campaign-studio/components/CreateCampaignDialog.tsx",
      "features/admin/campaign-studio/components/CampaignPilotList.tsx",
      "features/admin/campaign-studio/components/CampaignWorkspace.tsx",
      "app/(admin)/admin/campaign-studio/page.tsx",
      "app/(admin)/admin/campaign-studio/[campaignId]/page.tsx",
      "app/(app)/campaign-studio/page.tsx",
      "app/(app)/campaign-studio/[campaignId]/page.tsx",
      "app/(admin)/admin/page.tsx",
    ];
    const source = files
      .map((file) => readFileSync(path.join(root, file), "utf8"))
      .join("\n");

    expect(source).not.toMatch(/\bstart_date\b|\bend_date\b/i);
    expect(source).not.toMatch(
      /agency_membership|member_assignment|workspace_membership/i,
    );
    expect(source).toContain('basePath="/admin/campaign-studio"');
    expect(source).toContain("ROUTES.campaignStudio");
    expect(source).toContain("Campaign Studio");
  });
});
