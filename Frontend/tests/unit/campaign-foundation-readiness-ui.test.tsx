import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { CreativeIdeationWorkspace } from "@/features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace";
import {
  creativeFoundationSectionDefinitions,
  type CreativeIdeationWorkspace as Workspace,
} from "@/features/campaign-studio/creative-ideation/types";

const mocks = vi.hoisted(() => ({
  prepareCandidate: vi.fn(),
  evaluateCandidate: vi.fn(),
  publishCandidate: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }),
}));

vi.mock("@/features/campaign-studio/creative-ideation/actions", () => ({
  brainstormCreativeSectionAction: vi.fn(),
  evaluateCreativeBriefAction: vi.fn(),
  resolveCreativeEvaluationAction: vi.fn(),
}));

vi.mock("@/features/campaign-studio/creative-ideation/direction-actions", () => ({
  addUserCreativeDirectionAction: vi.fn(),
  approveCreativeDirectionAction: vi.fn(),
  clearApprovedCreativeDirectionAction: vi.fn(),
  developCopilotDirectionAction: vi.fn(),
  saveCopilotDirectionAction: vi.fn(),
  updateCreativeDirectionAction: vi.fn(),
}));

vi.mock("@/features/campaign-studio/creative-ideation/foundation-actions", () => ({
  revertCreativeFoundationToCurrentSnapshotAction: vi.fn(),
}));

vi.mock("@/features/campaign-studio/creative-ideation/candidate-actions", () => ({
  prepareCreativeFoundationCandidateAction: mocks.prepareCandidate,
  evaluateCreativeFoundationCandidateAction: mocks.evaluateCandidate,
  publishCreativeFoundationCandidateAction: mocks.publishCandidate,
}));

function workspace(
  approvedSectionCount = 6,
  snapshot = false,
  historicalSnapshot = false,
  sectionReadinessBySection: Workspace["foundationReadiness"]["sectionReadinessBySection"] = {},
): Workspace {
  const sections = creativeFoundationSectionDefinitions.map((section, index) => ({
    id: `section-${index + 1}`,
    key: section.key,
    content: "",
    markedDone: false,
    sortOrder: index + 1,
  }));
  const directions = creativeFoundationSectionDefinitions.map((section, index) => ({
    id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    sectionKey: section.key,
    title: `${section.label} direction`,
    content: `Approved thinking for ${section.label}`,
    origin: "USER" as const,
    approvedAt: index < approvedSectionCount ? "2026-08-10T08:30:00.000Z" : null,
    approvedBy: index < approvedSectionCount ? "profile-1" : null,
    sourceMessageId: null,
    createdAt: "2026-08-10T08:00:00.000Z",
    updatedAt: "2026-08-10T08:00:00.000Z",
  }));
  return {
    campaign: {
      id: "29342684-79dc-4072-a3ed-a218a7c65454",
      name: "QA Campaign",
    },
    brand: { id: "brand-1", name: "Bextudio" },
    knowledgeSet: {
      id: "knowledge-1",
      brainBuildId: "3621e085-90be-4e81-8124-f9168cd0c11b",
      brainBuildNumber: 7,
      vectorStoreId: "existing-store",
      readySourceCount: 5,
      expectedSourceCount: 5,
    },
    brief: {
      id: "brief-1",
      status: "DRAFT",
      languageCode: "en",
      approvedAt: null,
    },
    sections,
    directionsBySection: Object.fromEntries(
      directions.map((direction) => [direction.sectionKey, [direction]]),
    ),
    approvedDirectionsBySection: Object.fromEntries(
      directions
        .filter((direction) => direction.approvedAt)
        .map((direction) => [direction.sectionKey, direction]),
    ),
    savedDirectionCountsBySection: Object.fromEntries(
      directions.map((direction) => [direction.sectionKey, 1]),
    ),
    foundationReadiness: {
      readyDirectionIdsBySection: {},
      sectionReadinessBySection,
      readySectionCount: 0,
      requiredSectionCount: 6,
      currentSnapshot: snapshot
        ? {
            id: "snapshot-6",
            version: 2,
            brainBuildId: "3621e085-90be-4e81-8124-f9168cd0c11b",
            ruleVersion: "foundation-v1",
            ruleContentHash: "a".repeat(64),
          }
        : null,
      hasHistoricalSnapshot: historicalSnapshot,
      pendingChanges: [],
      canPublish: false,
      affectedArtifacts: [],
    },
    messagesBySection: {},
    evaluations: [],
    assets: [],
    gate: {
      unlocked: true,
      testBypassActive: false,
      missingDocumentTitles: [],
    },
  };
}

describe("Creative Foundation readiness UI", () => {
  beforeAll(() => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn(() => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.prepareCandidate.mockResolvedValue({
      ok: true,
      candidate: { id: "candidate-1", hash: "hash", reused: false },
    });
    mocks.evaluateCandidate.mockResolvedValue({
      ok: true,
      summary: { verdict: "APPROVED" },
    });
  });

  it("keeps the final confirmation hidden until every section has an approved direction", () => {
    render(<CreativeIdeationWorkspace workspace={workspace(5)} />);

    expect(screen.getByText("5 of 6 sections")).toBeInTheDocument();
    expect(screen.queryByText("Creative Platform")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Run Final Coherence Review" }),
    ).not.toBeInTheDocument();
  });

  it("materializes and evaluates all six approved directions before confirmation", async () => {
    render(<CreativeIdeationWorkspace workspace={workspace(6)} />);

    expect(screen.getByText("6 of 6 sections")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Run Final Coherence Review" }),
    );

    await waitFor(() =>
      expect(mocks.prepareCandidate).toHaveBeenCalledWith({
        campaignId: "29342684-79dc-4072-a3ed-a218a7c65454",
      }),
    );
    expect(mocks.evaluateCandidate).toHaveBeenCalledWith({
      campaignId: "29342684-79dc-4072-a3ed-a218a7c65454",
      candidateId: "candidate-1",
    });
    expect(mocks.refresh).toHaveBeenCalledOnce();
  });

  it("reuses an existing valid six-section snapshot state without offering confirmation", () => {
    render(<CreativeIdeationWorkspace workspace={workspace(6, true)} />);

    expect(screen.getByText(/Strategy V2 active/)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Go to Visual Development/ }),
    ).toHaveAttribute(
      "href",
      "/campaign-studio/29342684-79dc-4072-a3ed-a218a7c65454/visual-development",
    );
  });

  it("explains why an outdated Foundation must be reconfirmed", () => {
    render(
      <CreativeIdeationWorkspace
        workspace={workspace(6, false, true, {
          BIG_IDEA: {
            state: "STALE",
            staleAt: "2026-08-15T07:17:00.000Z",
            staleReason: "A selected Creative Direction dependency changed.",
          },
        })}
      />,
    );

    const readiness = screen.getByLabelText("Out-of-date Approved Strategy");
    expect(
      within(readiness).getByText("Approved Strategy is out of date"),
    ).toBeInTheDocument();
    expect(readiness).toHaveTextContent(
      "Big Idea changed on Aug 15. Review it, then reconfirm the Strategy.",
    );
    expect(within(readiness).getByRole("link", { name: "Big Idea" })).toHaveAttribute(
      "href",
      "/campaign-studio/29342684-79dc-4072-a3ed-a218a7c65454/creative-ideation?section=big_idea",
    );
    expect(
      screen.getByRole("button", { name: "Run Final Coherence Review" }),
    ).toBeInTheDocument();
  });
});
