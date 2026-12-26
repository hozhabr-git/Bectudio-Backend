import { readFileSync } from "node:fs";
import path from "node:path";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/auth/queries", () => ({
  requirePlatformOwner: vi.fn(),
}));
vi.mock("@/features/campaign-studio/access", () => ({
  requireCampaignStudioPilotUser: vi.fn(),
}));
vi.mock("@/features/campaign-studio/actions", () => ({
  createCampaignPilotAction: vi.fn(),
  deleteCampaignPilotAction: vi.fn(),
  uploadCampaignPilotDocumentAction: vi.fn(),
}));
vi.mock("@/features/admin/campaign-studio/services", () => ({
  listCampaignPilots: vi.fn(),
  listCampaignPilotBrands: vi.fn(),
  getCampaignPilotById: vi.fn(),
  getCampaignPilotDocumentBySlug: vi.fn(),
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
    useRouter: () => ({ refresh: vi.fn() }),
  };
});

import AdminCampaignStudioPage from "@/app/(admin)/admin/campaign-studio/page";
import CampaignStudioPage from "@/app/(app)/campaign-studio/page";
import CampaignWorkspacePage from "@/app/(app)/campaign-studio/[campaignId]/page";
import CampaignDocumentPage from "@/app/(app)/campaign-studio/[campaignId]/documents/[documentSlug]/page";
import {
  getCampaignPilotById,
  getCampaignPilotDocumentBySlug,
  listCampaignPilotBrands,
  listCampaignPilots,
} from "@/features/admin/campaign-studio/services";
import {
  campaignPilotDocumentSlots,
  type CampaignPilotWorkspaceData,
} from "@/features/admin/campaign-studio/types";
import { requirePlatformOwner } from "@/features/auth/queries";
import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";

const mockedGetCampaignPilotById = vi.mocked(getCampaignPilotById);
const mockedGetCampaignPilotDocumentBySlug = vi.mocked(
  getCampaignPilotDocumentBySlug,
);
const mockedListCampaignPilotBrands = vi.mocked(listCampaignPilotBrands);
const mockedListCampaignPilots = vi.mocked(listCampaignPilots);
const mockedRequireCampaignStudioPilotUser = vi.mocked(
  requireCampaignStudioPilotUser,
);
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
    slug: slot.slug,
    title: slot.title,
    phase: slot.phase,
    phaseLabel: slot.phaseLabel,
    description: slot.description,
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

function source(...files: string[]) {
  return files
    .map((file) => readFileSync(path.join(process.cwd(), file), "utf8"))
    .join("\n");
}

beforeEach(() => {
  vi.clearAllMocks();
  const authorized = {
    user: { id: "auth-owner", email: "owner@example.com" },
    profile: {
      id: ACTOR_ID,
      auth_user_id: "auth-owner",
      email: "owner@example.com",
      full_name: null,
      global_role: "PLATFORM_OWNER",
    },
  };
  mockedRequireCampaignStudioPilotUser.mockResolvedValue(authorized as never);
  mockedRequirePlatformOwner.mockResolvedValue(authorized as never);
  mockedListCampaignPilots.mockResolvedValue([]);
  mockedListCampaignPilotBrands.mockResolvedValue([
    { id: BRAND_ID, name: "Bextudio" },
  ]);
  mockedGetCampaignPilotById.mockResolvedValue(workspace);
  mockedGetCampaignPilotDocumentBySlug.mockResolvedValue({
    workspace,
    document: {
      ...workspace.documents[0],
      slug: "client-brief",
      description: "The Campaign brief.",
      currentVersion: null,
    },
    signedUrl: null,
    inlineUrl: null,
    fileName: null,
    versionHistory: [],
  });
});

describe("agency-facing Campaign Studio routes", () => {
  it("protects the Campaign list with the provisional Pilot helper", async () => {
    await CampaignStudioPage();

    expect(mockedRequireCampaignStudioPilotUser).toHaveBeenCalledWith(
      "/campaign-studio",
    );
    expect(mockedListCampaignPilots).toHaveBeenCalledTimes(1);
    expect(mockedListCampaignPilotBrands).toHaveBeenCalledTimes(1);
  });

  it("protects a Campaign workspace with the provisional Pilot helper", async () => {
    await CampaignWorkspacePage({
      params: Promise.resolve({ campaignId: CAMPAIGN_ID }),
      searchParams: Promise.resolve({ tab: "overview" }),
    });

    expect(mockedRequireCampaignStudioPilotUser).toHaveBeenCalledWith(
      `/campaign-studio/${CAMPAIGN_ID}`,
    );
    expect(mockedGetCampaignPilotById).toHaveBeenCalledWith(CAMPAIGN_ID);
  });

  it("protects all five exact user document-upload routes before loading a step", async () => {
    for (const document of workspace.documents) {
      mockedGetCampaignPilotDocumentBySlug.mockResolvedValueOnce({
        workspace,
        document: { ...document, currentVersion: null },
        signedUrl: null,
        inlineUrl: null,
        fileName: null,
        versionHistory: [],
      });

      await CampaignDocumentPage({
        params: Promise.resolve({
          campaignId: CAMPAIGN_ID,
          documentSlug: document.slug!,
        }),
      });

      expect(mockedRequireCampaignStudioPilotUser).toHaveBeenLastCalledWith(
        `/campaign-studio/${CAMPAIGN_ID}/documents/${document.slug}`,
      );
      expect(mockedGetCampaignPilotDocumentBySlug).toHaveBeenLastCalledWith(
        CAMPAIGN_ID,
        document.slug,
      );
    }
  });

  it("renders Campaign creation only on the agency-facing list", async () => {
    const agencyView = render(await CampaignStudioPage());
    expect(
      screen.getByRole("heading", { name: "Campaign Studio" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "New Campaign" }),
    ).toBeInTheDocument();
    agencyView.unmount();

    render(await AdminCampaignStudioPage());
    expect(
      screen.getByRole("heading", { name: "Campaign Studio Operations" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "New Campaign" }),
    ).not.toBeInTheDocument();
  });

  it("renders the approved Agency-facing Campaign Studio copy", async () => {
    const user = userEvent.setup();
    render(await CampaignStudioPage());

    expect(
      screen.getByText(
        "Create and manage campaigns from strategy documents through creative development and proposal.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Pilot|Platform Owner|Brand-scoped|strategy-document slots/i),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "New Campaign" }));

    expect(
      screen.getByText(
        "Create a campaign workspace, then add the strategy documents your team will use to build the Campaign Brain.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Select a client brand")).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText("e.g. Summer Product Launch"),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(
        "Add a short summary of the campaign objective or context.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Pilot|Platform Owner|Brand-scoped|strategy-document slots/i),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Create Campaign" }),
    ).toBeInTheDocument();
  });

  it("renders no fallback sentence for an absent Campaign description", async () => {
    mockedListCampaignPilots.mockResolvedValue([
      {
        id: CAMPAIGN_ID,
        name: "Launch Campaign",
        description: null,
        brand: { id: BRAND_ID, name: "Bextudio" },
        lifecycleStatus: "DRAFT",
        createdBy: ACTOR_ID,
        createdAt: "2026-07-29T08:00:00.000Z",
        updatedAt: "2026-07-30T08:00:00.000Z",
        progress: {
          uploaded: 0,
          total: 5,
          phaseOneUploaded: 0,
          phaseOneTotal: 3,
          phaseTwoUploaded: 0,
          phaseTwoTotal: 2,
        },
      },
    ]);

    render(await CampaignStudioPage());

    expect(
      screen.queryByText("No Campaign description added."),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Launch Campaign")).toBeInTheDocument();
  });
});

describe("Campaign Studio responsibility boundaries", () => {
  it("keeps the admin route monitoring-only and PLATFORM_OWNER-protected", async () => {
    render(await AdminCampaignStudioPage());

    expect(mockedRequirePlatformOwner).toHaveBeenCalledWith(
      "/admin/campaign-studio",
    );
    expect(mockedListCampaignPilotBrands).not.toHaveBeenCalled();
    expect(
      screen.getByText(/Agencies create Campaigns in the Campaign Studio/),
    ).toBeInTheDocument();
  });

  it("uses the shared Dashboard shell and design-system PageShell", () => {
    const appLayoutSource = source("app/(app)/layout.tsx");
    const campaignSurfaceSource = source(
      "app/(app)/campaign-studio/page.tsx",
      "app/(app)/campaign-studio/loading.tsx",
      "app/(app)/campaign-studio/[campaignId]/not-found.tsx",
      "features/admin/campaign-studio/components/CampaignWorkspace.tsx",
    );

    expect(appLayoutSource).toContain("<Sidebar");
    expect(appLayoutSource).toContain("<AppNavbar");
    expect(campaignSurfaceSource).toContain("<PageShell");
    expect(campaignSurfaceSource).toContain('maxWidth="6xl"');
    expect(campaignSurfaceSource).not.toMatch(
      /bg-\[#f5f4ef\]|border-slate|text-slate/i,
    );
  });

  it("keeps the Dashboard shell for an approved Pilot user without Brand access", () => {
    const appLayoutSource = source("app/(app)/layout.tsx");

    expect(appLayoutSource).toContain(
      "const campaignStudioPilotAccess = await resolveCampaignStudioNavigationAccess({",
    );
    expect(appLayoutSource).toMatch(
      /accessSummary\.status !== "ACTIVE_ACCESS"\s*&&\s*!campaignStudioPilotAccess/,
    );
  });

  it("wires product navigation from the server-resolved Pilot capability", () => {
    const sidebarSource = source("components/app/Sidebar.tsx");
    const appLayoutSource = source("app/(app)/layout.tsx");

    expect(appLayoutSource).toContain("resolveCampaignStudioNavigationAccess");
    expect(sidebarSource).toContain("canAccessCampaignStudioPilot");
    expect(sidebarSource).toContain("href={ROUTES.campaignStudio}");
    expect(sidebarSource).toContain("<span>Campaign Studio</span>");
    expect(sidebarSource).not.toContain('role === "ADMIN"');
  });

  it("grants Campaign Studio to platform owners and assigned brand members", () => {
    const accessSource = source("features/campaign-studio/access.ts");

    expect(accessSource).toContain("canAccessCampaignStudioPilot(profile)");
    expect(accessSource).toContain("user_agent_overrides");
    expect(accessSource).toContain("CAMPAIGN_STUDIO");
    expect(accessSource).toContain("requireUserProfile(nextPath)");
  });

  it("keeps creation out of the admin route implementation", () => {
    const adminSource = source(
      "app/(admin)/admin/campaign-studio/page.tsx",
    );

    expect(adminSource).not.toContain("CreateCampaignDialog");
    expect(adminSource).not.toContain("createCampaignPilotAction");
    expect(adminSource).not.toContain("listCampaignPilotBrands");
    expect(adminSource).toContain("Campaign Studio Operations");
  });

  it("contains no hardcoded user-email authorization", () => {
    const implementation = source(
      "features/campaign-studio/access.ts",
      "features/campaign-studio/actions.ts",
      "features/campaign-studio/document-upload-service.ts",
      "features/campaign-studio/components/CampaignDocumentUploadForm.tsx",
      "app/(app)/campaign-studio/page.tsx",
      "app/(app)/campaign-studio/[campaignId]/page.tsx",
      "app/(app)/campaign-studio/[campaignId]/documents/[documentSlug]/page.tsx",
    );

    expect(implementation).not.toMatch(
      /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
    );
  });

  it("introduces no Agency schema or assignment model", () => {
    const implementation = source(
      "features/campaign-studio/access.ts",
      "features/campaign-studio/actions.ts",
      "features/campaign-studio/document-upload-service.ts",
      "app/(app)/campaign-studio/page.tsx",
      "app/(app)/campaign-studio/[campaignId]/page.tsx",
      "app/(app)/campaign-studio/[campaignId]/documents/[documentSlug]/page.tsx",
    );

    expect(implementation).not.toMatch(
      /agency_memberships?|member_assignments?|workspace_memberships?/i,
    );
  });

  it("keeps the scoped upload separate from generation, Agent, Asset, and Proposal mutations", () => {
    const stepSource = source(
      "features/campaign-studio/access.ts",
      "features/campaign-studio/actions.ts",
      "features/campaign-studio/document-upload-service.ts",
      "features/campaign-studio/components/CampaignDocumentUploadForm.tsx",
      "app/(app)/campaign-studio/page.tsx",
      "app/(app)/campaign-studio/[campaignId]/page.tsx",
      "app/(app)/campaign-studio/[campaignId]/documents/[documentSlug]/page.tsx",
      "app/(admin)/admin/campaign-studio/page.tsx",
    );

    expect(stepSource).not.toMatch(
      /openrouter|generate[A-Z]|createAgent|createAsset|createProposal/i,
    );
  });
});
