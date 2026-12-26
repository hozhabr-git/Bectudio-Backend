import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ProposalWorkflowWorkspace } from "@/features/campaign-studio/proposal-builder/components/ProposalWorkflowWorkspace";
import type { ProposalWorkflowData } from "@/features/campaign-studio/proposal-builder/proposal-workflow";

const actions = vi.hoisted(() => ({
  brainstormProposalTrackAction: vi.fn(),
  buildProposalArchitectureAction: vi.fn(),
  evaluateProposalTrackAction: vi.fn(),
  freezeProposalArchitectureAction: vi.fn(),
  generateProposalSlideVisualAction: vi.fn(),
  publishProposalWorkflowAction: vi.fn(),
  reviewProposalBriefAction: vi.fn(),
  saveProposalSlidesAction: vi.fn(),
  saveProposalTrackAction: vi.fn(),
}));
const refresh = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock(
  "@/features/campaign-studio/proposal-builder/proposal-workflow-actions",
  () => actions,
);

const data: ProposalWorkflowData = {
  campaignId: "29342684-79dc-4072-a3ed-a218a7c65454",
  campaignName: "Launch campaign",
  brandName: "Brand",
  workflowId: "11111111-1111-4111-8111-111111111111",
  outputLocale: "en-US",
  textDirection: "ltr",
  status: "TRACKS",
  architectureVersion: 0,
  architectureFrozen: false,
  tracks: [
    {
      id: null,
      key: "DIGITAL_MARKETING",
      label: "Digital Marketing",
      content: "",
      brainstorm: null,
      evaluationStatus: "NOT_EVALUATED",
      evaluationSummary: null,
      approved: false,
    },
  ],
  slides: [],
  brandLogoUrl: null,
  kanoonLogoUrl: null,
  visualReady: false,
  message: null,
};

describe("Proposal workflow Stage 6 brainstorm UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    actions.brainstormProposalTrackAction.mockResolvedValue({
      ok: true,
      message: "One specialist Stage 6 idea is ready.",
      draft:
        "Idea: A channel-native launch loop\n\nDeliverables: three connected digital activations.",
    });
    actions.reviewProposalBriefAction.mockResolvedValue({
      ok: true,
      message: "Brief ready.",
      brief:
        "Objective: introduce the approved campaign message through measurable digital touchpoints.",
    });
  });

  it("opens Creative Development on Stage 01 even when later work already exists", () => {
    render(
      <ProposalWorkflowWorkspace
        data={{
          ...data,
          status: "VISUALS",
          architectureVersion: 2,
          architectureFrozen: true,
        }}
      />,
    );

    expect(
      screen.getByRole("tab", { name: /Execution Tracks/ }),
    ).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByRole("tab", { name: /Slide Visual Build/ }),
    ).toHaveAttribute("aria-selected", "false");
    expect(
      screen.getByRole("heading", { name: "Execution departments" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("heading", { name: "Slide Visual Build" }),
    ).not.toBeInTheDocument();
  });

  it("puts the specialist brainstorm result directly into the editable proposal", async () => {
    render(<ProposalWorkflowWorkspace data={data} />);

    fireEvent.click(screen.getByRole("button", { name: "Brainstorm a draft" }));

    await waitFor(() =>
      expect(
        (screen.getByLabelText("Department proposal") as HTMLTextAreaElement)
          .value,
      ).toContain("channel-native launch loop"),
    );
    expect(actions.brainstormProposalTrackAction).toHaveBeenCalledTimes(1);
  });

  it("shows a department brief with a dedicated copy control", async () => {
    render(<ProposalWorkflowWorkspace data={data} />);

    fireEvent.click(screen.getByRole("button", { name: "Review a brief" }));

    expect(
      await screen.findByText(/measurable digital touchpoints/),
    ).toBeVisible();
    expect(
      screen.getByRole("button", {
        name: "Copy Digital Marketing working brief",
      }),
    ).toBeEnabled();
  });

  it("remounts Proposal Architecture when a newly built version arrives", () => {
    const view = render(<ProposalWorkflowWorkspace data={data} />);
    fireEvent.click(
      screen.getByRole("tab", { name: /Proposal Architecture/ }),
    );
    expect(
      screen.getByRole("button", { name: "Build proposed architecture" }),
    ).toBeVisible();

    view.rerender(
      <ProposalWorkflowWorkspace
        data={{
          ...data,
          status: "ARCHITECTURE",
          architectureVersion: 1,
          slides: [
            {
              id: "22222222-2222-4222-8222-222222222222",
              trackEntryId: null,
              position: 1,
              included: true,
              title: "Film Production System",
              body: "A connected production proposal.",
              narrativeRole: "Open the campaign story",
              visualBrief: "A cinematic campaign system.",
              visualUrl: null,
              stale: false,
            },
          ],
        }}
      />,
    );

    expect(screen.getByDisplayValue("Film Production System")).toBeVisible();
  });
});
