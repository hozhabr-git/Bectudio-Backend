import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { CreativeIdeationWorkspace } from "@/features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace";
import {
  creativeFoundationSectionDefinitions,
  type CreativeDirection,
  type CreativeIdeationWorkspace as Workspace,
} from "@/features/campaign-studio/creative-ideation/types";

const mocks = vi.hoisted(() => ({
  brainstorm: vi.fn(),
  develop: vi.fn(),
  evaluate: vi.fn(),
  refresh: vi.fn(),
  save: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mocks.refresh }),
}));

vi.mock("@/features/campaign-studio/creative-ideation/actions", () => ({
  brainstormCreativeSectionAction: mocks.brainstorm,
  evaluateCreativeBriefAction: mocks.evaluate,
  resolveCreativeEvaluationAction: vi.fn(),
}));

vi.mock(
  "@/features/campaign-studio/creative-ideation/direction-actions",
  () => ({
    approveCreativeDirectionAction: vi.fn(),
    clearApprovedCreativeDirectionAction: vi.fn(),
    developCopilotDirectionAction: mocks.develop,
    saveCopilotDirectionAction: mocks.save,
    updateCreativeDirectionAction: vi.fn(),
  }),
);

vi.mock(
  "@/features/campaign-studio/creative-ideation/foundation-actions",
  () => ({
    finalizeCreativeFoundationForVisualDevelopmentAction: vi.fn(),
    revertCreativeFoundationToCurrentSnapshotAction: vi.fn(),
  }),
);

const approvedDirection: CreativeDirection = {
  id: "00000000-0000-4000-8000-000000000001",
  sectionKey: "BIG_IDEA",
  title: "Human-first direction",
  content: "A human idea ready for thoughtful development.",
  origin: "USER",
  approvedAt: "2026-08-10T08:30:00.000Z",
  approvedBy: "profile-1",
  sourceMessageId: null,
  createdAt: "2026-08-10T08:00:00.000Z",
  updatedAt: "2026-08-10T08:00:00.000Z",
};

const savedDirection: CreativeDirection = {
  id: "00000000-0000-4000-8000-000000000002",
  sectionKey: "BIG_IDEA",
  title: "A saved alternative",
  content: "A distinct creative route kept for later consideration.",
  origin: "COPILOT",
  approvedAt: null,
  approvedBy: null,
  sourceMessageId: "message-2",
  createdAt: "2026-08-10T09:00:00.000Z",
  updatedAt: "2026-08-10T09:00:00.000Z",
};

function workspace(): Workspace {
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
    sections: creativeFoundationSectionDefinitions.map((section, index) => ({
      id: `section-${index + 1}`,
      key: section.key,
      content: "",
      markedDone: false,
      sortOrder: index + 1,
    })),
    directionsBySection: { BIG_IDEA: [approvedDirection] },
    approvedDirectionsBySection: { BIG_IDEA: approvedDirection },
    savedDirectionCountsBySection: { BIG_IDEA: 1 },
    foundationReadiness: {
      readyDirectionIdsBySection: {},
      sectionReadinessBySection: {},
      readySectionCount: 0,
      requiredSectionCount: 6,
      currentSnapshot: null,
      hasHistoricalSnapshot: false,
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

function reflectionResult(direction: CreativeDirection) {
  return {
    ok: true as const,
    direction,
    evaluations: [
      {
        id: "evaluation-1",
        creativeDirectionId: direction.id,
        sectionKey: "BIG_IDEA" as const,
        status: "ALIGNED" as const,
        explanation: "The central thought is memorable.",
        violatedCriteria: ["Could the tension become more specific?"],
        evidenceSource: "Campaign strategy",
        recommendedText: "Develop the contrast in the opening moment.",
        sources: [],
      },
    ],
  };
}

describe("Creative Ideation mode separation", () => {
  beforeAll(() => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn(() => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });
    Object.defineProperty(HTMLElement.prototype, "clientHeight", {
      configurable: true,
      get(this: HTMLElement) {
        return this.dataset.directionHistoryPreview === "true" ? 20 : 0;
      },
    });
    Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
      configurable: true,
      get(this: HTMLElement) {
        if (this.dataset.directionHistoryPreview !== "true") return 0;
        return this.textContent?.startsWith("A previous") ? 40 : 20;
      },
    });
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.evaluate.mockResolvedValue(reflectionResult(approvedDirection));
    mocks.brainstorm.mockResolvedValue({
      ok: false,
      message: "Focused Brainstormer request stopped after routing.",
    });
  });

  it("shows approved and saved records in one Directions library", () => {
    const data = workspace();
    data.directionsBySection = {
      BIG_IDEA: [approvedDirection, savedDirection],
    };
    data.savedDirectionCountsBySection = { BIG_IDEA: 2 };

    render(<CreativeIdeationWorkspace workspace={data} />);

    expect(
      screen.getByRole("heading", { name: "Saved Directions" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Human-first direction")).toBeInTheDocument();
    expect(screen.getByText("A saved alternative")).toBeInTheDocument();
    const approvedBadge = screen.getByText("Approved Direction");
    expect(approvedBadge).toBeInTheDocument();
    expect(screen.getAllByText("Approved Direction")).toHaveLength(1);
    expect(approvedBadge.parentElement?.firstElementChild).toBe(approvedBadge);
    expect(screen.queryByText("Current")).not.toBeInTheDocument();
    expect(screen.queryByText("Refined")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("tab", { name: "Selected direction" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("tab", { name: /Alternative directions/ }),
    ).not.toBeInTheDocument();

    const savedDirections = screen.getByRole("region", {
      name: "Saved Directions",
    });
    const moreActions = within(savedDirections).getByRole("button", {
      name: "More direction actions",
    });
    expect(moreActions).toBeInTheDocument();
    const checkAlignment = within(savedDirections).getAllByRole("button", {
      name: "Evaluate with Brain",
    })[0];
    const edit = within(savedDirections).getAllByRole("button", {
      name: "Edit",
    })[0];
    expect(checkAlignment).toHaveClass("border", "bg-background");
    expect(checkAlignment).not.toHaveClass("bg-primary");
    expect(checkAlignment).toHaveAttribute("data-variant", "outline");
    expect(edit).toHaveAttribute("data-variant", "outline");
    expect(edit).toHaveClass("w-full");

    const source = readFileSync(
      join(
        process.cwd(),
        "features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx",
      ),
      "utf8",
    );
    const savedDirectionsMarkup = source.slice(
      source.indexOf('<section aria-label="Saved Directions">'),
      source.indexOf("No Saved Directions yet."),
    );
    expect(savedDirectionsMarkup).not.toContain("Explore another direction");
  });

  it("keeps creating new directions in the central Explore workspace", () => {
    const data = workspace();
    render(<CreativeIdeationWorkspace workspace={data} />);

    const savedDirections = screen.getByRole("complementary", {
      name: "Saved Directions",
    });
    expect(
      within(savedDirections).queryByRole("button", { name: "Explore" }),
    ).not.toBeInTheDocument();
    expect(
      within(savedDirections).queryByRole("button", { name: "New direction" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: "Brainstorm with Brain" }),
    ).toBeInTheDocument();
  });

  it("shows the section title beside a compact segmented mode control", () => {
    render(<CreativeIdeationWorkspace workspace={workspace()} />);

    const sectionTitle = screen.getByRole("heading", { name: "Big Idea" });
    const modeControl = screen.getByRole("tablist", {
      name: "Creative Strategy actions",
    });
    const brainstormTab = within(modeControl).getByRole("tab", {
      name: "Brainstorm with Brain",
    });
    const evaluateTab = within(modeControl).getByRole("tab", {
      name: "Evaluate with Brain",
    });

    expect(sectionTitle.parentElement).toContainElement(modeControl);
    expect(modeControl).toHaveClass(
      "inline-flex",
      "w-fit",
      "gap-1",
      "rounded-lg",
      "bg-muted",
      "p-[3px]",
    );
    expect(modeControl).not.toHaveClass("border");
    expect(modeControl).not.toHaveClass("justify-between", "border-b");
    expect(brainstormTab).toHaveClass(
      "rounded-md",
      "border-transparent",
      "bg-background",
    );
    expect(brainstormTab).not.toHaveClass("border-b-2");
    expect(evaluateTab).toHaveClass(
      "border-transparent",
      "bg-transparent",
      "text-muted-foreground",
    );

    fireEvent.click(evaluateTab);

    expect(screen.getByRole("heading", { name: "Big Idea" })).toBeVisible();
    expect(evaluateTab).toHaveClass("border-transparent", "bg-background");
    expect(evaluateTab).not.toHaveClass("border-b-2");
  });

  it("keeps Suggested direction actions connected to save and Evaluate with Brain", async () => {
    const data = workspace();
    const proposalMessage = {
      id: "message-suggestion",
      role: "ASSISTANT" as const,
      content: "A current Copilot suggestion to evaluate and save.",
      sources: [],
      createdAt: "2026-08-10T10:05:00.000Z",
    };
    const persistedDirection: CreativeDirection = {
      ...savedDirection,
      id: "00000000-0000-4000-8000-000000000003",
      sourceMessageId: proposalMessage.id,
    };
    data.messagesBySection = { BIG_IDEA: [proposalMessage] };
    mocks.save.mockResolvedValue({
      ok: true,
      direction: persistedDirection,
    });
    mocks.develop.mockResolvedValue({
      ok: true,
      direction: persistedDirection,
    });

    render(<CreativeIdeationWorkspace workspace={data} />);

    const suggestedCard = screen
      .getByText("A current Copilot suggestion to evaluate and save.")
      .closest("article");
    expect(suggestedCard).not.toBeNull();

    fireEvent.click(
      within(suggestedCard as HTMLElement).getByRole("button", {
        name: "Save",
      }),
    );

    await waitFor(() =>
      expect(mocks.save).toHaveBeenCalledWith({
        campaignId: "29342684-79dc-4072-a3ed-a218a7c65454",
        sectionKey: "BIG_IDEA",
        assistantMessageId: proposalMessage.id,
      }),
    );
    await waitFor(() =>
      expect(
        within(suggestedCard as HTMLElement).getByRole("button", {
          name: "Saved",
        }),
      ).toHaveAttribute("aria-disabled", "true"),
    );
    const askTheBrain = within(suggestedCard as HTMLElement).getByRole(
      "button",
      { name: "Evaluate with Brain" },
    );
    await waitFor(() => expect(askTheBrain).toBeEnabled());

    fireEvent.click(askTheBrain);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await waitFor(() =>
      expect(mocks.develop).toHaveBeenCalledWith({
        campaignId: "29342684-79dc-4072-a3ed-a218a7c65454",
        sectionKey: "BIG_IDEA",
        assistantMessageId: proposalMessage.id,
      }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole("tab", { name: "Evaluate with Brain" }),
      ).toHaveAttribute("aria-selected", "true"),
    );
  });

  it("keeps all three desktop columns within one adaptive shared height", () => {
    const source = readFileSync(
      join(
        process.cwd(),
        "features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx",
      ),
      "utf8",
    );

    expect(source).toContain("2xl:items-stretch");
    expect(source).toContain("grid-cols-[minmax(0,59.5rem)]");
    expect(source).toContain(
      "2xl:grid-cols-[18rem_minmax(0,59.5rem)_20rem]",
    );
    expect(source).toContain("justify-center");
    expect(source).toContain('className="w-full pb-4"');
    expect(source).toContain(
      "2xl:h-[clamp(44rem,calc(100dvh-2rem),56rem)]",
    );
    expect(source).toContain("2xl:min-h-max");
    expect(source).toContain("2xl:col-start-2 2xl:row-start-1 2xl:h-full");
    expect(source).toContain("overflow-visible rounded-lg border shadow-sm");
    expect(source).toContain("2xl:h-full 2xl:overflow-hidden");
    expect(source).toContain('data-saved-directions-scroll="true"');
    expect(source).toContain("2xl:overscroll-contain 2xl:[contain:size]");
  });

  it("keeps Explore Ideas routed only to the Brainstormer", async () => {
    const data = workspace();
    data.messagesBySection = {
      BIG_IDEA: [
        {
          id: "message-short-suggestion",
          role: "ASSISTANT",
          content: "A concise direction.",
          sources: [],
          createdAt: "2026-08-10T09:58:00.000Z",
        },
        {
          id: "message-request",
          role: "USER",
          content: "Explore a grounded creative direction.",
          sources: [],
          createdAt: "2026-08-10T09:59:00.000Z",
        },
        {
          id: "message-previous-suggestion",
          role: "ASSISTANT",
          content: "A previous Copilot direction built around grounded contrast.",
          sources: [],
          createdAt: "2026-08-10T10:00:00.000Z",
        },
        {
          id: "message-follow-up-request",
          role: "USER",
          content: "Make the direction feel more human and immediate.",
          sources: [],
          createdAt: "2026-08-10T10:04:00.000Z",
        },
        {
          id: "message-suggestion",
          role: "ASSISTANT",
          content: "A current Copilot suggestion to use as creative contrast.",
          sources: [],
          createdAt: "2026-08-10T10:05:00.000Z",
        },
      ],
    };
    render(<CreativeIdeationWorkspace workspace={data} />);

    const explorePanel = screen.getByRole("tabpanel", { name: "Brainstorm with Brain" });
    const composer = within(explorePanel).getByRole("textbox", {
      name: "Brainstorm with Brain",
    });
    const activeProposalHeading = within(explorePanel).getByText(
      "A current Copilot suggestion to use as creative contrast.",
    );
    const earlierSuggestionsToggle = within(explorePanel).getByRole("button", {
      name: "Earlier suggestions (2)",
    });
    const historySection = earlierSuggestionsToggle.closest("section");
    const thread = explorePanel.querySelector(
      '[data-creative-copilot-thread="true"]',
    );
    const centreColumn = screen.getByRole("main");

    expect(thread).toContainElement(activeProposalHeading);
    expect(thread).toContainElement(earlierSuggestionsToggle);
    expect(centreColumn.parentElement).toHaveClass(
      "grid-cols-[minmax(0,59.5rem)]",
      "justify-center",
      "2xl:grid-cols-[18rem_minmax(0,59.5rem)_20rem]",
    );
    expect(composer.parentElement).toHaveClass("flex", "items-end", "gap-2");
    expect(activeProposalHeading).toHaveClass("text-base", "font-semibold");
    expect(thread).toHaveClass("p-4");
    expect(explorePanel).toHaveClass("flex", "flex-col");
    expect(historySection).toHaveAttribute("data-earlier-suggestions", "true");

    fireEvent.click(earlierSuggestionsToggle);
    const historyScroll = explorePanel.querySelector(
      "#creative-copilot-earlier-suggestions",
    );
    const previousDirection = within(historyScroll as HTMLElement).getByText(
      "A previous Copilot direction built around grounded contrast.",
    );
    const conciseDirection = within(historyScroll as HTMLElement).getByText(
      "A concise direction.",
    );
    expect(previousDirection).toHaveClass("line-clamp-2");
    expect(conciseDirection).toHaveClass("line-clamp-2");
    expect(historyScroll).not.toHaveTextContent(
      "Explore a grounded creative direction.",
    );
    expect(historyScroll).not.toHaveTextContent(
      "Make the direction feel more human and immediate.",
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const ideationCard = explorePanel.querySelector(
      '[data-active-creative-direction-proposal="true"]',
    );
    expect(ideationCard).toHaveTextContent(
      "A current Copilot suggestion to use as creative contrast.",
    );
    expect(ideationCard).toHaveClass("w-full");
    expect(ideationCard).not.toHaveClass("mx-auto", "max-w-[45rem]");
    const activeProposal = within(ideationCard as HTMLElement).getByText(
      "A current Copilot suggestion to use as creative contrast.",
    );
    expect(activeProposal).toHaveClass(
      "text-base",
      "font-semibold",
    );
    expect(activeProposal).not.toHaveClass("line-clamp-1");
    expect(ideationCard).not.toHaveClass("hover:-translate-y-0.5");
    expect(ideationCard).not.toHaveClass("hover:border-primary/40");
    expect(ideationCard).not.toHaveClass("hover:shadow-md");
    expect(ideationCard).toHaveAttribute("data-new-proposal", "false");
    expect(
      within(ideationCard as HTMLElement).queryByRole("button", {
        name: "Show more",
      }),
    ).not.toBeInTheDocument();
    expect(
      within(ideationCard as HTMLElement).queryByRole("button", {
        name: "Show less",
      }),
    ).not.toBeInTheDocument();
    expect(
      within(ideationCard as HTMLElement).getByRole("button", {
        name: "Evaluate with Brain",
      }),
    ).toBeEnabled();
    expect(
      within(ideationCard as HTMLElement).getByRole("button", {
        name: "Save",
      }),
    ).toBeEnabled();
    expect(within(explorePanel).getByText("Direction")).toBeVisible();
    expect(
      activeProposalHeading.compareDocumentPosition(composer) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(
      within(explorePanel).queryByRole("button", {
        name: "Explore another direction",
      }),
    ).not.toBeInTheDocument();
    expect(
      within(explorePanel).queryByText(
        "Campaign Brain context + current direction",
      ),
    ).not.toBeInTheDocument();

    fireEvent.click(
      within(explorePanel).getByRole("button", {
        name: "Try a different direction",
      }),
    );
    expect(composer).toHaveValue(
      "Explore a meaningfully different direction for Big Idea.",
    );
    expect(mocks.brainstorm).not.toHaveBeenCalled();

    fireEvent.change(
      composer,
      { target: { value: "Explore a more human opening." } },
    );
    mocks.brainstorm.mockResolvedValueOnce({
      ok: true,
      suggestion: "A newly generated direction with a human opening.",
      evidenceStatus: "SUFFICIENT",
      sources: [],
      assistantMessageId: "message-new-suggestion",
      assistantMessageCreatedAt: "2026-08-10T10:10:00.000Z",
    });
    fireEvent.click(screen.getByRole("button", { name: "Brainstorm with Brain" }));

    await waitFor(() =>
      expect(mocks.brainstorm).toHaveBeenCalledWith({
        campaignId: "29342684-79dc-4072-a3ed-a218a7c65454",
        sectionKey: "BIG_IDEA",
        request: "Explore a more human opening.",
        directionId: approvedDirection.id,
      }),
    );
    await waitFor(() =>
      expect(
        explorePanel.querySelector(
          '[data-active-creative-direction-proposal="true"]',
        ),
      ).toHaveAttribute("data-new-proposal", "true"),
    );
    const newProposalCard = explorePanel.querySelector(
      '[data-active-creative-direction-proposal="true"]',
    );
    expect(newProposalCard).toHaveClass(
      "animate-in",
      "border-primary/60",
      "shadow-md",
      "ring-2",
      "ring-primary/20",
      "fade-in-0",
      "slide-in-from-bottom-1",
      "zoom-in-95",
    );
    expect(
      newProposalCard?.querySelector('[data-active-proposal-surface="true"]'),
    ).toHaveClass("bg-primary/[0.07]");
    expect(
      within(newProposalCard as HTMLElement).getByText("New"),
    ).toBeVisible();
    expect(
      within(newProposalCard as HTMLElement).getByText(
        "A newly generated direction with a human opening.",
      ),
    ).not.toHaveClass("line-clamp-1");
    expect(mocks.evaluate).not.toHaveBeenCalled();
  });

  it("submits from the composer with Enter and preserves Shift+Enter", async () => {
    render(<CreativeIdeationWorkspace workspace={workspace()} />);

    const composer = screen.getByRole("textbox", {
      name: "Brainstorm with Brain",
    });
    fireEvent.change(composer, {
      target: { value: "Explore a quieter creative direction." },
    });

    fireEvent.keyDown(composer, { key: "Enter", shiftKey: true });
    expect(mocks.brainstorm).not.toHaveBeenCalled();

    fireEvent.keyDown(composer, { key: "Enter" });
    await waitFor(() =>
      expect(mocks.brainstorm).toHaveBeenCalledWith({
        campaignId: "29342684-79dc-4072-a3ed-a218a7c65454",
        sectionKey: "BIG_IDEA",
        request: "Explore a quieter creative direction.",
        directionId: approvedDirection.id,
      }),
    );
  });

  it("grows the Evaluate with Brain Direction editor without internal scrolling", () => {
    render(<CreativeIdeationWorkspace workspace={workspace()} />);

    fireEvent.click(screen.getByRole("tab", { name: "Evaluate with Brain" }));
    const editor = screen.getByLabelText("Direction");
    Object.defineProperty(editor, "scrollHeight", {
      configurable: true,
      value: 196,
    });

    fireEvent.change(editor, {
      target: { value: approvedDirection.content + " Additional detail." },
    });

    expect(editor).toHaveAttribute("rows", "2");
    expect(editor).toHaveClass("resize-none", "overflow-y-hidden");
    expect(editor).not.toHaveClass("max-h-[140px]", "overflow-y-auto");
    expect(editor.parentElement?.parentElement).toHaveClass("w-full");
    expect(editor.parentElement?.parentElement).not.toHaveClass(
      "mx-auto",
      "max-w-[45rem]",
    );
    expect(editor).toHaveStyle({ height: "196px", overflowY: "hidden" });
  });

  it("keeps proposal, history, composer, and Strategist actions out of Evaluate with Brain mode", async () => {
    render(<CreativeIdeationWorkspace workspace={workspace()} />);

    fireEvent.click(screen.getByRole("tab", { name: "Evaluate with Brain" }));
    const alignmentPanel = screen.getByRole("tabpanel", {
      name: "Evaluate with Brain",
    });

    expect(
      document.getElementById("creative-copilot-panel-explore"),
    ).not.toBeVisible();
    expect(
      screen.queryByRole("textbox", { name: "Brainstorm with Brain" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Brainstorm with Brain" }),
    ).not.toBeInTheDocument();

    const editor = within(alignmentPanel).getByLabelText("Direction");
    expect(editor).toHaveValue(approvedDirection.content);
    expect(editor).toHaveAttribute("dir", "auto");
    expect(editor).toHaveAttribute("rows", "2");
    expect(editor).toHaveClass("resize-none", "overflow-y-hidden");
    expect(editor).not.toHaveClass("max-h-[140px]", "overflow-y-auto");
    expect(editor).toHaveAttribute(
      "placeholder",
      "Write the Direction you want to compare against the Campaign Brain…",
    );
    expect(
      screen.queryByRole("button", { name: "Approve Direction" }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      within(alignmentPanel).getByRole("button", { name: "Evaluate with Brain" }),
    );

    await waitFor(() =>
      expect(mocks.evaluate).toHaveBeenCalledWith({
        campaignId: "29342684-79dc-4072-a3ed-a218a7c65454",
        sectionKey: "BIG_IDEA",
        directionId: approvedDirection.id,
        directionContent: approvedDirection.content,
      }),
    );
    expect(mocks.brainstorm).not.toHaveBeenCalled();
    expect(screen.getByText("Questions worth considering")).toBeInTheDocument();
    expect(
      screen.getByText("Connection to campaign thinking"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Approve Direction" }),
    ).not.toBeInTheDocument();
  });

  it("submits edited human thinking for evaluator reflection without changing mode", async () => {
    const userDirection: CreativeDirection = {
      ...approvedDirection,
      id: "00000000-0000-4000-8000-000000000002",
      title: null,
      content: "A new human direction that is not current.",
      approvedAt: null,
      approvedBy: null,
    };
    mocks.evaluate.mockResolvedValue(reflectionResult(userDirection));
    render(<CreativeIdeationWorkspace workspace={workspace()} />);

    fireEvent.click(screen.getByRole("tab", { name: "Evaluate with Brain" }));
    const alignmentPanel = screen.getByRole("tabpanel", {
      name: "Evaluate with Brain",
    });
    fireEvent.change(within(alignmentPanel).getByLabelText("Direction"), {
      target: { value: userDirection.content },
    });
    fireEvent.click(
      within(alignmentPanel).getByRole("button", { name: "Evaluate with Brain" }),
    );

    await waitFor(() =>
      expect(mocks.evaluate).toHaveBeenCalledWith({
        campaignId: "29342684-79dc-4072-a3ed-a218a7c65454",
        sectionKey: "BIG_IDEA",
        directionId: approvedDirection.id,
        directionContent: userDirection.content,
      }),
    );
    expect(mocks.brainstorm).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Approve Direction" }),
      ).toBeEnabled(),
    );
  });

  it("keeps approval unavailable when the current alignment review has insufficient evidence", () => {
    const direction: CreativeDirection = {
      ...savedDirection,
      origin: "USER",
      sourceMessageId: null,
    };
    const data = workspace();
    data.directionsBySection = { BIG_IDEA: [direction] };
    data.approvedDirectionsBySection = {};
    data.evaluations = [
      {
        id: "evaluation-insufficient",
        creativeDirectionId: direction.id,
        sectionKey: "BIG_IDEA",
        status: "INSUFFICIENT_EVIDENCE",
        explanation: "Campaign Knowledge cannot support a conclusion yet.",
        violatedCriteria: [],
        evidenceSource: null,
        confidence: 0.2,
        sources: [],
        resolvedAt: null,
        createdAt: "2026-08-10T10:00:00.000Z",
      },
    ];

    render(<CreativeIdeationWorkspace workspace={data} />);
    fireEvent.click(screen.getByRole("tab", { name: "Evaluate with Brain" }));

    expect(
      screen.getByRole("button", { name: "Approve Direction" }),
    ).toBeDisabled();
    expect(
      screen.getByText(
        /Campaign Knowledge does not provide enough evidence to approve this direction yet/,
      ),
    ).toBeVisible();
  });

  it("persists direct reflection input through the existing user Direction action", () => {
    const source = readFileSync(
      join(
        process.cwd(),
        "features",
        "campaign-studio",
        "creative-ideation",
        "actions.ts",
      ),
      "utf8",
    );
    const resolver = source.slice(
      source.indexOf("async function findReflectionDirection"),
      source.indexOf("function validateEvaluationEvidence"),
    );

    expect(resolver).toContain('.eq("origin", "USER")');
    expect(resolver).toContain('.eq("content", input.content ?? "")');
    expect(resolver).toContain("addUserCreativeDirectionAction({");
    expect(resolver).not.toContain('.from("campaign_creative_directions").insert');

    const serviceSource = readFileSync(
      join(
        process.cwd(),
        "features",
        "campaign-studio",
        "creative-ideation",
        "services.ts",
      ),
      "utf8",
    );
    expect(serviceSource).toContain("input_direction_content_hash");
    expect(serviceSource).toContain(
      "currentDirectionHashes.get(directionId) !== inputHash",
    );
  });
});
