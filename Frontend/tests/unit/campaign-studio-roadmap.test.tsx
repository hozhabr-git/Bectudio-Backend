import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const realtimeHarness = vi.hoisted(() => ({
  onPayload: null as null | ((payload: { new: Record<string, unknown> }) => void),
}));

vi.mock("@/components/review/PdfTextLayerViewer", () => ({
  PdfTextLayerViewer: ({ fileUrl }: { fileUrl: string }) => (
    <div data-file-url={fileUrl} data-testid="campaign-pdf-viewer" />
  ),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => {
    const channel = {
      on: vi.fn().mockImplementation(
        (
          _event: string,
          _filter: Record<string, unknown>,
          callback: (payload: { new: Record<string, unknown> }) => void,
        ) => {
          realtimeHarness.onPayload = callback;
          return channel;
        },
      ),
      subscribe: vi.fn().mockImplementation((callback?: (status: string) => void) => {
        callback?.("SUBSCRIBED");
        return channel;
      }),
    };
    return {
      channel: vi.fn(() => channel),
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          })),
        })),
      })),
      removeChannel: vi.fn().mockResolvedValue(undefined),
    };
  },
}));

import { CampaignDocumentWorkspace } from "@/features/campaign-studio/components/CampaignDocumentWorkspace";
import { CampaignRoadmapWorkspace } from "@/features/campaign-studio/components/CampaignRoadmapWorkspace";
import {
  campaignPilotDocumentSlots,
  type CampaignPilotDocumentWorkspaceData,
  type CampaignPilotWorkspaceData,
} from "@/features/admin/campaign-studio/types";

const CAMPAIGN_ID = "33333333-3333-4333-8333-333333333333";

function buildWorkspace({
  ready = false,
}: {
  ready?: boolean;
} = {}): CampaignPilotWorkspaceData {
  return {
    campaign: {
      id: CAMPAIGN_ID,
      brandId: "11111111-1111-4111-8111-111111111111",
      name: "Summer Campaign",
      description: "A focused Campaign Pilot.",
      lifecycleStatus: "DRAFT",
      createdBy: "22222222-2222-4222-8222-222222222222",
      createdAt: "2026-07-29T08:00:00.000Z",
      updatedAt: "2026-07-29T08:00:00.000Z",
    },
    brand: {
      id: "11111111-1111-4111-8111-111111111111",
      name: "Atlas Urban Living QA",
    },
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
      hasCurrentVersion: ready,
      currentVersion: ready
        ? {
            id: `version-${index + 1}`,
            fileId: `file-${index + 1}`,
            versionNumber: 1,
            reviewStatus: slot.approvalRequired
              ? "APPROVED"
              : "NOT_REQUIRED",
          }
        : null,
    })),
    progress: {
      uploaded: ready ? 5 : 0,
      total: 5,
      phaseOneUploaded: ready ? 3 : 0,
      phaseOneTotal: 3,
      phaseTwoUploaded: ready ? 2 : 0,
      phaseTwoTotal: 2,
    },
    brainBuild: ready
      ? {
          id: "44444444-4444-4444-8444-444444444444",
          buildNumber: 1,
          status: "READY",
          startedAt: "2026-07-29T08:59:00.000Z",
          completedAt: "2026-07-29T09:00:00.000Z",
          createdAt: "2026-07-29T08:59:00.000Z",
          updatedAt: "2026-07-29T09:00:00.000Z",
        }
      : null,
    proposalBuilderReady: ready,
  };
}

describe("Campaign Studio roadmap", () => {
  it("renders two document phases with three and two PDF-viewer steps", () => {
    render(<CampaignRoadmapWorkspace workspace={buildWorkspace()} />);

    expect(screen.queryByText("Draft")).not.toBeInTheDocument();
    expect(screen.queryByText("5 / 5 documents")).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Back to all campaigns" }),
    ).toHaveAttribute("href", "/campaign-studio");

    expect(
      screen.getAllByText("Campaign Reference Documents").length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText("Campaign Strategy and Media Plan").length,
    ).toBeGreaterThan(0);
    expect(
      document.querySelectorAll('[data-roadmap-phase="1"] [data-document-type]'),
    ).toHaveLength(3);
    expect(
      document.querySelectorAll('[data-roadmap-phase="2"] [data-document-type]'),
    ).toHaveLength(2);

    for (const slot of campaignPilotDocumentSlots) {
      expect(
        document.querySelector(`[data-document-type="${slot.type}"]`),
      ).toHaveAttribute(
        "href",
        `/campaign-studio/${CAMPAIGN_ID}/documents/${slot.slug}`,
      );
    }
  });

  it("matches the Brand Brain intro alignment and roadmap progress copy", () => {
    const view = render(<CampaignRoadmapWorkspace workspace={buildWorkspace()} />);

    expect(
      screen.getByRole("heading", {
        name: "Building the Summer Campaign Campaign Brain",
      }).closest("div"),
    ).toHaveClass("mx-auto", "max-w-[600px]");
    expect(
      screen.getByRole("heading", {
        name: "Building the Summer Campaign Campaign Brain",
      }),
    ).toHaveClass("!mb-3");
    expect(
      screen.getByRole("heading", {
        name: "Building the Summer Campaign Campaign Brain",
      }).closest("header"),
    ).toHaveClass("!mb-12");
    expect(
      screen.getByText("Build Campaign Brain · Atlas Urban Living QA"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Client Brand · Atlas Urban Living QA")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Summer Campaign" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Current phase:")).toBeInTheDocument();
    expect(screen.getAllByText("Campaign Reference Documents").length).toBeGreaterThan(0);
    expect(screen.getByText("0% complete")).toBeInTheDocument();
    expect(screen.queryByText(/documents ready/)).not.toBeInTheDocument();

    view.rerender(
      <CampaignRoadmapWorkspace workspace={buildWorkspace({ ready: true })} />,
    );

    expect(screen.getByText("All phases")).toBeInTheDocument();
    expect(screen.getByText("100% complete")).toBeInTheDocument();
    expect(screen.queryByText("Current phase:")).not.toBeInTheDocument();
  });

  it("matches the Build Roadmap phase-card disclosure and sub-step structure", () => {
    render(<CampaignRoadmapWorkspace workspace={buildWorkspace()} />);

    const phaseOneToggle = screen.getByRole("button", {
      name: /PHASE 01.*Hide steps/i,
    });
    const phaseOnePanel = document.querySelector("#campaign-phase-1-panel");
    const phaseTwoToggle = screen.getByRole("button", {
      name: /PHASE 02.*View steps/i,
    });

    expect(phaseOneToggle).toHaveAttribute("aria-expanded", "true");
    expect(phaseOnePanel).toHaveAttribute("aria-hidden", "false");
    expect(phaseTwoToggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getAllByText("Phase steps")).toHaveLength(2);
    expect(screen.getByText("3 total")).toBeInTheDocument();
    expect(screen.getByText("1.01")).toBeInTheDocument();
    expect(screen.getByText("1.02")).toBeInTheDocument();
    expect(screen.getByText("1.03")).toBeInTheDocument();
    expect(screen.getAllByText("In preparation")).toHaveLength(5);

    fireEvent.click(phaseOneToggle);
    expect(phaseOneToggle).toHaveAttribute("aria-expanded", "false");
    expect(phaseOnePanel).toHaveAttribute("aria-hidden", "true");
    expect(
      screen.getByRole("button", { name: /PHASE 01.*View steps/i }),
    ).toBeInTheDocument();

    fireEvent.click(phaseOneToggle);
    expect(phaseOneToggle).toHaveAttribute("aria-expanded", "true");
    expect(phaseOnePanel).toHaveAttribute("aria-hidden", "false");
  });

  it("collapses both phases once each one is complete", () => {
    // Two phases in the same state must look the same. Phase 1 used to open
    // on every load regardless of its status, so a fully complete Phase 1 sat
    // expanded next to an equally complete, collapsed Phase 2.
    render(<CampaignRoadmapWorkspace workspace={buildWorkspace({ ready: true })} />);

    expect(
      screen.getByRole("button", { name: /PHASE 01.*View steps/i }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.getByRole("button", { name: /PHASE 02.*View steps/i }),
    ).toHaveAttribute("aria-expanded", "false");
  });

  it("opens Phase 02 as the actionable phase once Phase 01 is complete", () => {
    const workspace = buildWorkspace();
    for (const document of workspace.documents.filter(
      (candidate) => candidate.phase === 1,
    )) {
      document.hasCurrentVersion = true;
      document.currentVersion = {
        id: `${document.id}-version`,
        fileId: `${document.id}-file`,
        versionNumber: 1,
        reviewStatus: document.approvalRequired ? "APPROVED" : "NOT_REQUIRED",
      };
    }

    render(<CampaignRoadmapWorkspace workspace={workspace} />);

    expect(
      screen.getByRole("button", { name: /PHASE 01.*View steps/i }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.getByRole("button", { name: /PHASE 02.*Hide steps/i }),
    ).toHaveAttribute("aria-expanded", "true");
  });

  it("activates the Campaign Brain milestone and stops the timeline at its dot", () => {
    const view = render(<CampaignRoadmapWorkspace workspace={buildWorkspace()} />);

    const terminal = document.querySelector(
      '[data-roadmap-terminal="true"]',
    );
    const terminalNode = document.querySelector(
      '[data-roadmap-node="campaign-brain"]',
    );
    const incomingConnectors = () =>
      document.querySelectorAll(
        '[data-roadmap-connector="campaign-brain-incoming"]',
      );

    expect(terminal).not.toBeNull();
    expect(terminalNode).toHaveAttribute("data-roadmap-state", "inactive");
    expect(incomingConnectors()).toHaveLength(1);
    for (const connector of incomingConnectors()) {
      expect(connector).toHaveAttribute("data-roadmap-state", "inactive");
    }
    expect(
      terminal?.querySelector('[data-roadmap-orientation="vertical"]'),
    ).not.toBeInTheDocument();
    expect(
      terminal?.querySelector('[data-roadmap-connector="campaign-brain-card"]'),
    ).toHaveAttribute("data-roadmap-orientation", "horizontal");

    view.rerender(
      <CampaignRoadmapWorkspace
        workspace={{ ...buildWorkspace({ ready: true }), brainBuild: null }}
      />,
    );

    expect(terminalNode).toHaveAttribute("data-roadmap-state", "active");
    for (const connector of incomingConnectors()) {
      expect(connector).toHaveAttribute("data-roadmap-state", "active");
    }

    view.rerender(
      <CampaignRoadmapWorkspace workspace={buildWorkspace({ ready: true })} />,
    );

    expect(terminalNode).toHaveAttribute("data-roadmap-state", "complete");
    for (const connector of incomingConnectors()) {
      expect(connector).toHaveAttribute("data-roadmap-state", "complete");
    }
  });

  it("exposes three phases with six Campaign Brain agents while preserving the Brain gate", () => {
    const view = render(
      <CampaignRoadmapWorkspace workspace={buildWorkspace()} />,
    );

    expect(
      document.querySelectorAll('[data-agent-active="false"]'),
    ).toHaveLength(3);
    expect(screen.getByText("6 agents locked")).toBeInTheDocument();
    expect(screen.getAllByText("Brainstorm + Evaluator · 2 agents")).toHaveLength(3);
    expect(screen.queryByRole("link", { name: /Creative Brief/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Build Campaign Brain" })).not.toBeInTheDocument();
    expect(
      screen.getByText("Complete the reference and strategy documents to unlock the Campaign Brain."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /Complete each phase in order to unlock Creative Strategy, Visual Development, and Creative Development\./,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Alignment Reviewer/)).not.toBeInTheDocument();

    view.rerender(
      <CampaignRoadmapWorkspace
        workspace={{ ...buildWorkspace({ ready: true }), brainBuild: null }}
      />,
    );
    expect(
      screen.getByText("Campaign Brain is being prepared"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "The approved source documents are ready. Campaign Brain creation starts automatically after the final Phase 02 approval.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Build Campaign Brain" }),
    ).not.toBeInTheDocument();

    view.rerender(
      <CampaignRoadmapWorkspace workspace={buildWorkspace({ ready: true })} />,
    );

    expect(
      document.querySelectorAll('[data-agent-active="true"]'),
    ).toHaveLength(3);
    expect(screen.getByText("6 of 6 agents active")).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Campaign Brain status" })).toHaveTextContent(
      "Campaign Brain is ready",
    );
    expect(screen.getByText("The approved Campaign knowledge is active. Creative Strategy, Visual Development and Creative Development are available.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Creative Brief/ })).toHaveAttribute(
      "href",
      `/campaign-studio/${CAMPAIGN_ID}/creative-ideation`,
    );
    expect(screen.getByRole("link", { name: /Creative Development/ })).toHaveAttribute(
      "href",
      `/campaign-studio/${CAMPAIGN_ID}/proposal-builder`,
    );
    expect(screen.getByRole("link", { name: /Visual Development/ })).toHaveAttribute(
      "href",
      `/campaign-studio/${CAMPAIGN_ID}/visual-development`,
    );
    expect(screen.queryByText("Creative Alignment Reviewer")).not.toBeInTheDocument();
  });

  it("tracks a Brain build with a truthful 60-second estimate and an overdue state", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-18T12:00:15.000Z"));
    const workspace = buildWorkspace({ ready: true });
    const pendingBuild = {
      id: "55555555-5555-4555-8555-555555555555",
      buildNumber: 2,
      status: "BUILDING" as const,
      startedAt: "2026-08-18T12:00:00.000Z",
      completedAt: null,
      createdAt: "2026-08-18T12:00:00.000Z",
      updatedAt: "2026-08-18T12:00:00.000Z",
    };
    workspace.latestBrainBuild = pendingBuild;

    const view = render(<CampaignRoadmapWorkspace workspace={workspace} />);

    expect(screen.getByText("00:45")).toBeInTheDocument();
    expect(screen.getByText("Estimated time remaining")).toBeInTheDocument();
    expect(screen.getByText("6 agents locked")).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(46_000));
    expect(
      screen.getByText("Taking longer than usual · still tracking live"),
    ).toBeInTheDocument();
    expect(screen.queryByText("00:00")).not.toBeInTheDocument();

    view.unmount();
    vi.useRealTimers();
  });

  it("keeps Creative Development locked until all approved visual knowledge is indexed", () => {
    const workspace = buildWorkspace({ ready: true });
    workspace.proposalBuilderReady = false;
    render(<CampaignRoadmapWorkspace workspace={workspace} />);

    expect(document.querySelectorAll('[data-agent-active="true"]')).toHaveLength(2);
    expect(document.querySelectorAll('[data-agent-active="false"]')).toHaveLength(1);
    expect(screen.getByText("4 of 6 agents active")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Creative Development/ })).not.toBeInTheDocument();
  });

  it("unlocks all six agents when Supabase Realtime reports the latest File Search as ready", () => {
    const workspace = buildWorkspace({ ready: true });
    workspace.latestBrainBuild = {
      id: "55555555-5555-4555-8555-555555555555",
      buildNumber: 2,
      status: "PENDING",
      startedAt: null,
      completedAt: null,
      createdAt: "2026-08-18T12:00:00.000Z",
      updatedAt: "2026-08-18T12:00:00.000Z",
    };

    render(<CampaignRoadmapWorkspace workspace={workspace} />);
    expect(screen.getByText("6 agents locked")).toBeInTheDocument();
    expect(realtimeHarness.onPayload).not.toBeNull();

    act(() => {
      realtimeHarness.onPayload?.({
        new: {
          brain_build_id: "55555555-5555-4555-8555-555555555555",
          build_number: 2,
          status: "READY",
          started_at: "2026-08-18T12:00:01.000Z",
          completed_at: "2026-08-18T12:00:43.000Z",
          created_at: "2026-08-18T12:00:00.000Z",
          updated_at: "2026-08-18T12:00:43.000Z",
        },
      });
    });

    expect(screen.getByText("6 of 6 agents active")).toBeInTheDocument();
    expect(document.querySelectorAll('[data-agent-active="true"]')).toHaveLength(3);
  });

  it("dispatches a queued Brain build through the authenticated campaign route", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ processed: true }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const workspace = buildWorkspace({ ready: true });
    workspace.latestBrainBuild = {
      id: "55555555-5555-4555-8555-555555555555",
      buildNumber: 2,
      status: "PENDING",
      startedAt: null,
      completedAt: null,
      createdAt: "2026-08-18T12:00:00.000Z",
      updatedAt: "2026-08-18T12:00:00.000Z",
    };

    const view = render(<CampaignRoadmapWorkspace workspace={workspace} />);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/campaign-studio/${CAMPAIGN_ID}/brain-build`,
        expect.objectContaining({ method: "POST", credentials: "same-origin" }),
      ),
    );

    view.unmount();
    vi.unstubAllGlobals();
  });
});

describe("Campaign document viewer steps", () => {
  it("renders the shared user PDF upload on all five document routes", () => {
    const workspace = buildWorkspace();
    for (const document of workspace.documents) {
      const data: CampaignPilotDocumentWorkspaceData = {
        workspace,
        document,
        signedUrl: null,
        inlineUrl: null,
        fileName: null,
        versionHistory: [],
      };
      const view = render(<CampaignDocumentWorkspace data={data} />);

      expect(
        screen.getByRole("heading", { name: document.title }),
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          document.phase === 2
            ? "PHASE 2 · STRATEGY DOCUMENT"
            : "PHASE 1 · REFERENCE DOCUMENT",
        ),
      ).toBeInTheDocument();
      if (document.type === "CAMPAIGN_STRATEGY") {
        expect(
          screen.getByText(
            "The strategic direction for the campaign, including the core idea, messaging, and activation logic.",
          ),
        ).toBeInTheDocument();
      }
      if (document.type === "MEDIA_PLAN") {
        expect(
          screen.getByText(
            "The channel and media plan that turns the campaign strategy into an executable rollout.",
          ),
        ).toBeInTheDocument();
      }
      expect(screen.getByText("Awaiting upload")).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: `Upload ${document.title}` }),
      ).toBeInTheDocument();
      expect(screen.getByLabelText("PDF file")).toHaveAttribute(
        "accept",
        ".pdf,application/pdf",
      );
      expect(
        screen.getByRole("button", { name: "Upload PDF" }),
      ).toBeInTheDocument();
      expect(screen.getAllByText("PDF only · Max 10 MB")).toHaveLength(2);
      expect(screen.queryByText("In preparation")).not.toBeInTheDocument();
      expect(
        screen.queryByRole("link", { name: "Back to Campaign Roadmap" }),
      ).not.toBeInTheDocument();
      view.unmount();
    }
  });

  it("uses the shared PDF viewer card hierarchy for a Phase 2 Campaign document", () => {
    const workspace = buildWorkspace({ ready: true });
    const strategy = workspace.documents.find(
      (document) => document.type === "CAMPAIGN_STRATEGY",
    );
    expect(strategy).toBeDefined();
    const draftStrategy = {
      ...strategy!,
      currentVersion: {
        ...strategy!.currentVersion!,
        reviewStatus: "DRAFT" as const,
      },
    };

    render(
      <CampaignDocumentWorkspace
        data={{
          workspace,
          document: draftStrategy,
          signedUrl: "https://example.test/download.pdf?token=download",
          inlineUrl: "https://example.test/inline.pdf?token=inline",
          fileName: "campaign-strategy-v2.pdf",
          versionHistory: [
            {
              id: "version-current",
              fileId: "file-current",
              fileName: "campaign-strategy-v2.pdf",
              fileSizeBytes: 2 * 1024 * 1024,
              versionNumber: 2,
              isCurrent: true,
              reviewStatus: "DRAFT",
              uploadedBy: {
                id: "uploader-1",
                label: "Campaign Owner",
              },
              uploadedAt: "2026-08-01T10:30:00.000Z",
            },
            {
              id: "version-history",
              fileId: "file-history",
              fileName: "campaign-strategy-v1.pdf",
              fileSizeBytes: 1024,
              versionNumber: 1,
              isCurrent: false,
              reviewStatus: "DRAFT",
              uploadedBy: {
                id: "uploader-1",
                label: "Campaign Owner",
              },
              uploadedAt: "2026-07-31T09:00:00.000Z",
            },
          ],
        }}
      />,
    );

    expect(screen.getByTestId("campaign-pdf-viewer")).toHaveAttribute(
      "data-file-url",
      "https://example.test/inline.pdf?token=inline",
    );
    expect(
      screen.queryByRole("link", { name: "Open PDF" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("PHASE 2 · STRATEGY DOCUMENT"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "The strategic direction for the campaign, including the core idea, messaging, and activation logic.",
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Draft")).toHaveLength(1);
    expect(screen.queryByText("Current version")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Campaign Strategy in preparation",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Ready for review")).not.toBeInTheDocument();
    expect(screen.queryByText("Review status")).not.toBeInTheDocument();
    expect(
      screen.queryByText(
        "This page reflects the document's recorded review state.",
        { exact: false },
      ),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Status")).not.toBeInTheDocument();
    const currentVersionSummary = screen.getByRole("region", {
      name: "Current version summary",
    });
    expect(
      within(currentVersionSummary).queryByText("Version"),
    ).not.toBeInTheDocument();
    expect(
      within(currentVersionSummary).queryByText("Version 2"),
    ).not.toBeInTheDocument();
    expect(
      within(currentVersionSummary).queryByText("File size"),
    ).not.toBeInTheDocument();
    expect(
      within(currentVersionSummary).queryByText("2.0 MB"),
    ).not.toBeInTheDocument();
    expect(
      within(currentVersionSummary).getByText("campaign-strategy"),
    ).toBeInTheDocument();
    expect(
      within(currentVersionSummary).queryByText("campaign-strategy-v2.pdf"),
    ).not.toBeInTheDocument();
    expect(
      within(currentVersionSummary).getByText(
        "Uploaded by Campaign Owner · Aug 1, 2026, 10:30 AM UTC",
      ),
    ).toBeInTheDocument();
    const documentToolbar = screen.getByLabelText("Document toolbar");
    const currentVersionActions = within(documentToolbar).getByRole(
      "group",
      { name: "Current version actions" },
    );
    expect(
      within(currentVersionActions).getByRole("button", {
        name: "Download PDF",
      }),
    ).toBeInTheDocument();
    expect(
      within(currentVersionActions).getByRole("button", {
        name: "Update document",
      }),
    ).toBeInTheDocument();
    expect(
      within(currentVersionActions).getByRole("button", {
        name: "Previous versions (1)",
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("campaign-document-update-callout"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("campaign-previous-versions"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("campaign-pdf-viewer").parentElement,
    ).toHaveClass("review-doc-surface");
    expect(document.body.innerHTML).not.toContain("bextudio-files");
    expect(document.body.innerHTML).not.toContain(
      "https://example.test/download.pdf?token=download",
    );
    fireEvent.click(
      within(currentVersionActions).getByRole("button", {
        name: "Update document",
      }),
    );
    const updateDialog = screen.getByRole("dialog", {
      name: "Update document",
    });
    expect(
      within(updateDialog).getByText(
        "Upload a new PDF only if the document has changed. The current file will remain available in previous versions.",
      ),
    ).toBeInTheDocument();
    expect(
      within(updateDialog).getAllByText("PDF only \u00b7 Maximum 10 MB")[0],
    ).toBeInTheDocument();
    expect(
      within(updateDialog).getByRole("button", { name: "Upload PDF" }),
    ).toBeInTheDocument();
    expect(
      document.querySelector<HTMLInputElement>(
        'input[name="expected_current_version_id"]',
      )?.value,
    ).toBe("version-current");
    fireEvent.click(within(updateDialog).getByRole("button", { name: "Cancel" }));
    expect(
      screen.queryByRole("dialog", { name: "Update document" }),
    ).not.toBeInTheDocument();
    expect(
      within(currentVersionSummary).getByText("campaign-strategy"),
    ).toBeInTheDocument();

    fireEvent.click(
      within(currentVersionActions).getByRole("button", {
        name: "Previous versions (1)",
      }),
    );
    const previousVersionsPanel = screen.getByRole("dialog", {
      name: "Previous versions (1)",
    });
    expect(
      within(previousVersionsPanel).queryByText("Version 2"),
    ).not.toBeInTheDocument();
    expect(
      within(previousVersionsPanel).getByText("Version 1"),
    ).toBeInTheDocument();
    expect(
      within(previousVersionsPanel).queryByText("Current"),
    ).not.toBeInTheDocument();
    const historicalRow = within(previousVersionsPanel).getByTestId(
      "campaign-historical-version-row",
    );
    expect(historicalRow).toHaveTextContent("campaign-strategy-v1.pdf");
    expect(historicalRow).toHaveTextContent(
      "Uploaded Jul 31, 2026, 9:00 AM UTC by Campaign Owner",
    );
    expect(
      within(historicalRow).getByRole("button", {
        name: "Download Version 1",
      }),
    ).toBeInTheDocument();
    for (const label of [
      "View",
      "Open",
      "Preview",
      "Edit",
      "Replace",
      "Delete",
      "Upload",
    ]) {
      expect(
        within(historicalRow).queryByText(label, { exact: true }),
      ).not.toBeInTheDocument();
    }
  });

  it("keeps Phase 1 review logic out of the user-facing current-version UI", () => {
    const workspace = buildWorkspace({ ready: true });
    const clientBrief = workspace.documents.find(
      (document) => document.type === "CLIENT_BRIEF",
    );
    expect(clientBrief).toBeDefined();

    render(
      <CampaignDocumentWorkspace
        data={{
          workspace,
          document: clientBrief!,
          signedUrl: "https://example.test/client-brief-download.pdf",
          inlineUrl: "https://example.test/client-brief-inline.pdf",
          fileName: "client-brief-v2.pdf",
          versionHistory: [
            {
              id: "client-brief-current",
              fileId: "client-brief-file",
              fileName: "client-brief-v2.pdf",
              fileSizeBytes: 2048,
              versionNumber: 2,
              isCurrent: true,
              reviewStatus: "NOT_REQUIRED",
              uploadedBy: {
                id: "uploader-1",
                label: "Campaign Owner",
              },
              uploadedAt: "2026-08-01T10:30:00.000Z",
            },
          ],
        }}
      />,
    );

    expect(
      screen.getByText("PHASE 1 · REFERENCE DOCUMENT"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Draft")).not.toBeInTheDocument();
    expect(screen.getByText("Reference ready")).toBeInTheDocument();
    expect(screen.queryByText("NOT_REQUIRED")).not.toBeInTheDocument();
    expect(screen.queryByText("Current version")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Client Brief ready to read",
      }),
    ).toBeInTheDocument();
    const currentVersionSummary = screen.getByRole("region", {
      name: "Current version summary",
    });
    expect(
      within(currentVersionSummary).getByText("client-brief"),
    ).toBeInTheDocument();
    expect(
      within(currentVersionSummary).queryByText("client-brief-v2.pdf"),
    ).not.toBeInTheDocument();
    expect(
      within(currentVersionSummary).queryByText("Version 2"),
    ).not.toBeInTheDocument();
    expect(
      within(currentVersionSummary).queryByText("File size"),
    ).not.toBeInTheDocument();
    expect(within(currentVersionSummary).queryByText("2 KB")).not.toBeInTheDocument();
    expect(
      within(currentVersionSummary).getByText(
        "Uploaded by Campaign Owner · Aug 1, 2026, 10:30 AM UTC",
      ),
    ).toBeInTheDocument();
    expect(
      within(screen.getByLabelText("Document toolbar")).getByRole("button", {
        name: "Download PDF",
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Previous versions/ }),
    ).not.toBeInTheDocument();
  });
});
