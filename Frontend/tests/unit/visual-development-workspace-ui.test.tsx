import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

import { ProposalBuilderWorkspace } from "@/features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace";
import type { ExecutionAssetsWorkspaceData } from "@/features/campaign-studio/proposal-builder/execution-assets-ui-types";
import { VisualDevelopmentWorkspace } from "@/features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace";
import type { VisualDevelopmentWorkspaceData } from "@/features/campaign-studio/visual-development/ui-types";

const actionMocks = vi.hoisted(() => ({
  evaluateArtDirectionUiAction: vi.fn(),
  evaluateKeyVisualUiAction: vi.fn(),
  evaluateMoodboardUiAction: vi.fn(),
  generateArtDirectionUiAction: vi.fn(),
  generateKeyVisualUiAction: vi.fn(),
  generateMoodboardUiAction: vi.fn(),
  markArtDirectionReadyUiAction: vi.fn(),
  markMoodboardReadyUiAction: vi.fn(),
  saveArtDirectionUiAction: vi.fn(),
  selectKeyVisualUiAction: vi.fn(),
  structureArtDirectionUiAction: vi.fn(),
  uploadKeyVisualUiAction: vi.fn(),
  uploadMoodboardUiAction: vi.fn(),
}));

const refresh = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

vi.mock("next/image", () => ({
  default: ({ alt, src }: { alt: string; src: string }) => (
    <span aria-label={alt} data-image-src={src} role="img" />
  ),
}));

vi.mock(
  "@/features/campaign-studio/visual-development/ui-actions",
  () => actionMocks,
);

const artContent = {
  visual_principles: "Editorial restraint with an unmistakable focal idea.",
  form_structure: "One dominant form with a supporting modular system.",
  color_logic: "Warm neutrals with one high-energy accent.",
  material_texture: "Tactile paper, brushed metal, and controlled grain.",
  lighting_atmosphere: "Directional daylight with soft falloff.",
  composition_framing: "Confident asymmetry and generous breathing room.",
  typography_relationship: "Type supports the image without competing with it.",
  pattern_visual_language: "A repeatable cropped-line motif.",
  casting_styling: "Natural, contemporary, and unforced.",
  environment: "Minimal real-world settings with useful context.",
  negative_space_logo_safe: "Reserve the upper-left field for brand assets.",
  production_constraints:
    "Adaptable to studio and lightweight location shoots.",
  style_constraints: "Avoid generic luxury codes and decorative excess.",
  do: ["Keep one visual idea dominant"],
  dont: ["Over-layer decorative elements"],
};

function workspace(
  overrides: Partial<VisualDevelopmentWorkspaceData> = {},
): VisualDevelopmentWorkspaceData {
  return {
    campaignId: "29342684-79dc-4072-a3ed-a218a7c65454",
    campaignName: "QA Campaign",
    brandName: "Bextudio",
    brain: {
      buildId: "3621e085-90be-4e81-8124-f9168cd0c11b",
      buildNumber: 7,
      applicable: true,
    },
    foundation: {
      id: "11111111-1111-4111-8111-111111111111",
      version: 1,
      status: "READY",
      staleReason: null,
      staleAt: null,
    },
    stages: {
      ART_DIRECTION: "AVAILABLE",
      KEY_VISUALS: "LOCKED",
      MOODBOARD: "LOCKED",
    },
    artDirections: [],
    readyArtDirectionId: null,
    candidates: [],
    moodboards: [],
    ...overrides,
  };
}

function readyWorkspace(): VisualDevelopmentWorkspaceData {
  return workspace({
    stages: {
      ART_DIRECTION: "READY",
      KEY_VISUALS: "READY",
      MOODBOARD: "IN_PROGRESS",
    },
    readyArtDirectionId: "22222222-2222-4222-8222-222222222222",
    artDirections: [
      {
        id: "22222222-2222-4222-8222-222222222222",
        version: 2,
        content: artContent,
        status: "READY_FOR_KEY_VISUALS",
        staleReason: null,
        staleAt: null,
        reflection: null,
        createdAt: "2026-08-10T08:00:00.000Z",
      },
    ],
    candidates: [
      {
        id: "33333333-3333-4333-8333-333333333333",
        version: 1,
        title: "The precise reveal",
        visualBrief: {
          core_concept: "Reveal the product through controlled layers.",
          subject_structure:
            "A centered product emerging through one aperture.",
          material_texture: "Brushed metal and translucent paper.",
          palette: "Warm white, charcoal, electric cyan.",
          lighting: "Single soft directional source.",
          composition_framing: "Portrait frame with protected negative space.",
          typography: "Compact sans-serif caption system.",
          pattern_visual_language: "Layered apertures.",
          mood_narrative: "Confident discovery.",
          production_notes: "Practical tabletop build.",
        },
        visionManifest: {
          asset_id: "44444444-4444-4444-8444-444444444444",
          hash: "asset-hash",
          mime: "image/png",
          dimensions: { width: 1536, height: 1024 },
          provenance: { source: "provider" },
          rights_status: "PROVIDER_TERMS",
          parent_ids: [],
          subject_structure: "Centered product",
          material_texture: "Metal and paper",
          palette: "Warm neutral and cyan",
          lighting: "Soft directional",
          composition_framing: "Portrait",
          typography_ocr: "None",
          pattern_visual_language: "Apertures",
          mood_narrative: "Confident discovery",
          evidence: { observed: [], inferred: [], unknown: [] },
          model_version: "test-model",
        },
        origin: "COPILOT",
        route: "TEXT_TO_IMAGE",
        rightsStatus: "PROVIDER_TERMS",
        evaluationState: "ALIGNED",
        selectedForMoodboard: true,
        selectionVersion: 1,
        status: "ACTIVE",
        staleReason: null,
        staleAt: null,
        asset: {
          id: "44444444-4444-4444-8444-444444444444",
          width: 1536,
          height: 1024,
          signedUrl: null,
        },
        reflection: null,
        createdAt: "2026-08-10T08:10:00.000Z",
      },
      {
        id: "55555555-5555-4555-8555-555555555555",
        version: 1,
        title: "Material signal",
        visualBrief: {
          core_concept: "Make the material itself the message.",
          subject_structure: "Macro crop.",
          material_texture: "Tactile surface.",
          palette: "Monochrome.",
          lighting: "Raking light.",
          composition_framing: "Extreme close-up.",
          typography: "No embedded type.",
          pattern_visual_language: "Repeating grain.",
          mood_narrative: "Material confidence.",
          production_notes: "Macro lens required.",
        },
        visionManifest: {
          asset_id: "66666666-6666-4666-8666-666666666666",
          hash: "asset-hash-2",
          mime: "image/png",
          dimensions: { width: 1024, height: 1024 },
          provenance: { source: "provider" },
          rights_status: "PROVIDER_TERMS",
          parent_ids: [],
          subject_structure: "Macro crop",
          material_texture: "Tactile",
          palette: "Monochrome",
          lighting: "Raking light",
          composition_framing: "Square",
          typography_ocr: "None",
          pattern_visual_language: "Grain",
          mood_narrative: "Material confidence",
          evidence: { observed: [], inferred: [], unknown: [] },
          model_version: "test-model",
        },
        origin: "USER",
        route: "UPLOAD",
        rightsStatus: "OWNED",
        evaluationState: "NEEDS_ATTENTION",
        selectedForMoodboard: true,
        selectionVersion: 1,
        status: "ACTIVE",
        staleReason: null,
        staleAt: null,
        asset: {
          id: "66666666-6666-4666-8666-666666666666",
          width: 1024,
          height: 1024,
          signedUrl: null,
        },
        reflection: null,
        createdAt: "2026-08-10T08:12:00.000Z",
      },
    ],
    moodboards: [
      {
        id: "77777777-7777-4777-8777-777777777777",
        version: 1,
        visualRationale:
          "A compact visual system built from light, material, and aperture.",
        status: "DRAFT",
        evaluationState: "ALIGNED",
        rightsStatus: "ACCEPTABLE",
        selectedConceptIds: [
          "33333333-3333-4333-8333-333333333333",
          "55555555-5555-4555-8555-555555555555",
        ],
        staleReason: null,
        staleAt: null,
        items: [
          {
            id: "88888888-8888-4888-8888-888888888888",
            position: 1,
            sourceKind: "KEY_VISUAL_CONCEPT",
            sourceCandidateId: "33333333-3333-4333-8333-333333333333",
            caption: "Hero aperture",
            visualRationale: "Carries the primary compositional rule.",
            asset: { id: null, width: null, height: null, signedUrl: null },
            reflections: [],
          },
        ],
        reflection: null,
        createdAt: "2026-08-10T08:20:00.000Z",
      },
    ],
  });
}

function lockedProposal(): ExecutionAssetsWorkspaceData {
  return {
    campaignId: "11111111-1111-4111-8111-111111111111",
    campaignName: "Campaign",
    brandName: "Brand",
    assetTypes: [],
    enabledAssetTypeKeys: [],
    revisionWorkflow: { state: "READY" },
    gate: {
      state: "BLOCK",
      code: "MISSING_CONFIRMED_MOODBOARD",
      message: "A human-confirmed READY_FOR_PROPOSAL Moodboard is required.",
      stale: true,
    },
    assets: [],
    assetGroups: [],
  };
}

describe("Visual Development workspace UI", () => {
  it("renders Visual Development without cross-workspace tabs", () => {
    render(<VisualDevelopmentWorkspace data={workspace()} />);
    expect(
      screen.queryByRole("tab", { name: "Creative Brief" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("tab", { name: "Visual Development" }),
    ).not.toBeInTheDocument();
    const stageNavigation = screen.getByRole("navigation", {
      name: "Visual Development stages",
    });
    expect(stageNavigation).toHaveClass(
      "rounded-lg",
      "border",
      "bg-card",
      "p-3",
    );
    expect(stageNavigation).not.toHaveClass(
      "bg-muted/25",
      "border-r",
      "shadow-sm",
    );
    const selectedStage = within(stageNavigation).getByRole("button", {
      name: /Visual LanguageReady to start/,
    });
    expect(selectedStage).toHaveClass("bg-muted", "px-3", "py-2");
    expect(selectedStage.parentElement).not.toHaveClass(
      "overflow-y-auto",
      "overscroll-contain",
      "[scrollbar-gutter:stable]",
    );
    expect(within(stageNavigation).getByText("3 stages")).toBeInTheDocument();
    expect(
      within(stageNavigation).queryByText("Three-stage workspace"),
    ).not.toBeInTheDocument();
    expect(
      within(stageNavigation).getByText("Visual Language"),
    ).toBeInTheDocument();
    expect(within(stageNavigation).getByText("Key Visual")).toBeInTheDocument();
    expect(within(stageNavigation).getByText("Moodboard")).toBeInTheDocument();
  });

  it("keeps Proposal Builder as a standalone workspace", () => {
    render(<ProposalBuilderWorkspace data={lockedProposal()} />);

    expect(
      screen.getByRole("heading", { name: "Campaign Proposal Builder" }),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("proposal-builder-workspace"),
    ).toBeInTheDocument();
    // The workflow surface is supplied by the dedicated Proposal Builder route,
    // never by Creative Brief or Visual Development.
    expect(
      screen.queryByRole("tab", { name: "Build" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("tab", { name: "Evaluate" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("tab", { name: "Presentation Builder" }),
    ).not.toBeInTheDocument();
  });

  it("keeps downstream stages visible and explains their backend gates", () => {
    render(<VisualDevelopmentWorkspace data={workspace()} />);

    fireEvent.click(screen.getByRole("button", { name: /02Key Visual/ }));
    expect(
      screen.getByText(
        "Visual Language needs to be ready before a Key Visual can be developed.",
      ),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /03Moodboard/ }));
    expect(
      screen.getByText(
        "Select at least one Key Visual before building the Moodboard.",
      ),
    ).toBeInTheDocument();
  });

  it("structures user-authored Visual Language for review before saving", async () => {
    actionMocks.structureArtDirectionUiAction.mockResolvedValue({
      ok: true,
      message: "Review the structured Visual Language before saving.",
      content: artContent,
      complete: true,
    });
    actionMocks.saveArtDirectionUiAction.mockResolvedValue({
      ok: true,
      message: "Visual Language changes were saved as a new draft.",
      id: "22222222-2222-4222-8222-222222222223",
    });
    render(<VisualDevelopmentWorkspace data={workspace()} />);

    fireEvent.click(screen.getByRole("tab", { name: "Evaluate with Brain" }));
    const ownWork = screen.getByPlaceholderText(
      "Paste your own Visual Language…",
    );
    fireEvent.change(ownWork, {
      target: { value: "Quiet geometry, warm light, and tactile materials." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Structure it" }));

    await waitFor(() =>
      expect(actionMocks.structureArtDirectionUiAction).toHaveBeenCalledWith({
        campaignId: "29342684-79dc-4072-a3ed-a218a7c65454",
        foundationSnapshotId: "11111111-1111-4111-8111-111111111111",
        text: "Quiet geometry, warm light, and tactile materials.",
      }),
    );
    expect(
      screen.getByRole("heading", { name: "Review your Visual Language" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Visual Principles")).toHaveValue(
      artContent.visual_principles,
    );

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Save Visual Language" }),
      ).toBeEnabled(),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Save Visual Language" }),
    );
    await waitFor(() =>
      expect(actionMocks.saveArtDirectionUiAction).toHaveBeenCalledWith({
        campaignId: "29342684-79dc-4072-a3ed-a218a7c65454",
        foundationSnapshotId: "11111111-1111-4111-8111-111111111111",
        content: artContent,
      }),
    );
  });

  it("keeps provenance private while retaining artifact dates", () => {
    render(<VisualDevelopmentWorkspace data={readyWorkspace()} />);
    fireEvent.click(screen.getByRole("button", { name: /02Key Visual/ }));

    expect(
      screen.queryByText("Generated by Art Director"),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Added by you")).not.toBeInTheDocument();
    expect(screen.queryByText("Origin")).not.toBeInTheDocument();
    expect(screen.getAllByText(/Aug 10, 2026/).length).toBeGreaterThan(0);
  });

  it("does not present a saved evaluation as judging unsaved edits", async () => {
    const evaluated = readyWorkspace();
    evaluated.artDirections[0]!.reflection = {
      id: "99999999-9999-4999-8999-999999999998",
      status: "ALIGNED",
      findings: [
        {
          criterion: "campaign_alignment",
          status: "ALIGNED",
          evidence: "The visual system carries the approved campaign idea.",
          impact: "The work stays recognizably connected to the strategy.",
          explanation: "The core visual principles are consistent.",
        },
      ],
      createdAt: "2026-08-10T08:05:00.000Z",
    };

    render(<VisualDevelopmentWorkspace data={evaluated} />);
    expect(screen.getByText("Visual Principles")).toBeInTheDocument();
    expect(screen.getByText("Form & Structure")).toBeInTheDocument();
    expect(screen.getByText("Color Logic")).toBeInTheDocument();
    expect(screen.getByText("Material & Texture")).toBeInTheDocument();
    expect(screen.getByText("Lighting & Atmosphere")).toBeInTheDocument();
    expect(screen.getByText("Composition & Framing")).toBeInTheDocument();
    expect(screen.getByText("Typography")).toBeInTheDocument();
    expect(screen.getByText("Pattern & Visual Language")).toBeInTheDocument();
    expect(screen.getByText("Styling / Casting")).toBeInTheDocument();
    expect(screen.getByText("Environment")).toBeInTheDocument();
    expect(
      screen.getByText("Negative Space / Logo Safety"),
    ).toBeInTheDocument();
    expect(screen.getByText("Production Constraints")).toBeInTheDocument();
    expect(screen.getByText("Style Constraints")).toBeInTheDocument();
    expect(screen.getByText("Do")).toBeInTheDocument();
    expect(screen.getByText("Do").parentElement).not.toHaveClass(
      "md:col-span-2",
    );
    expect(screen.getByText("Don’t")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Evaluate with Brain" }));
    expect(
      screen.getByRole("heading", { name: "Campaign Brain response" }),
    ).toBeInTheDocument();
    expect(screen.getByText("campaign_alignment")).toBeInTheDocument();
    expect(
      screen.getByText("The core visual principles are consistent."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "The work stays recognizably connected to the strategy.",
      ),
    ).toBeInTheDocument();

    fireEvent.pointerDown(
      screen.getByRole("button", { name: "More Visual Language actions" }),
      { button: 0, ctrlKey: false },
    );
    const editVisualLanguageItem = await screen.findByRole("menuitem", {
      name: "Edit Visual Language",
    });
    const writeVisualLanguageItem = screen.getByRole("menuitem", {
      name: "Write my own direction",
    });
    expect(editVisualLanguageItem.querySelector("svg")).toBeInTheDocument();
    expect(writeVisualLanguageItem.querySelector("svg")).toHaveClass(
      "lucide-pen-line",
    );
    fireEvent.click(editVisualLanguageItem);

    expect(
      screen.queryByRole("heading", { name: "Campaign Brain response" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(
        "Save or cancel your changes to return to the Campaign Brain response.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Draft")).not.toBeInTheDocument();
    expect(screen.queryByText("Approved")).not.toBeInTheDocument();
  });

  it("asks the existing Visual Development Brainstorm agent for a different direction", async () => {
    actionMocks.generateArtDirectionUiAction.mockResolvedValue({
      ok: true,
      id: "99999999-9999-4999-8999-999999999999",
      message: "Visual Language draft is ready to explore.",
    });

    render(<VisualDevelopmentWorkspace data={readyWorkspace()} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Try a different direction" }),
    );

    await waitFor(() =>
      expect(actionMocks.generateArtDirectionUiAction).toHaveBeenCalledWith({
        campaignId: "29342684-79dc-4072-a3ed-a218a7c65454",
        foundationSnapshotId: "11111111-1111-4111-8111-111111111111",
        request: expect.stringContaining(
          "Explore a meaningfully different Visual Language direction",
        ),
      }),
    );
    const request = actionMocks.generateArtDirectionUiAction.mock.calls.at(
      -1,
    )?.[0].request as string;
    expect(request).toContain("Current Visual Language:");
    expect(request).toContain("Don’t:");
    expect(request.length).toBeLessThanOrEqual(4_000);
  });

  it("scrolls to and focuses the own direction composer", async () => {
    const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");
    render(<VisualDevelopmentWorkspace data={readyWorkspace()} />);

    fireEvent.pointerDown(
      screen.getByRole("button", { name: "More Visual Language actions" }),
      { button: 0, ctrlKey: false },
    );
    fireEvent.click(
      await screen.findByRole("menuitem", {
        name: "Write my own direction",
      }),
    );

    const composer = (await screen.findByPlaceholderText(
      "Paste your own Visual Language…",
    )) as HTMLTextAreaElement;
    await waitFor(() => expect(composer).toHaveFocus());
    expect(composer).toHaveProperty("selectionStart", composer.value.length);
    expect(composer).toHaveProperty("selectionEnd", composer.value.length);
    expect(scrollIntoView).toHaveBeenCalledWith({
      behavior: "smooth",
      block: "center",
    });
    scrollIntoView.mockRestore();
  });

  it("can replace a stale Visual Language from the current approved Strategy", async () => {
    actionMocks.generateArtDirectionUiAction.mockResolvedValue({
      ok: true,
      id: "99999999-9999-4999-8999-999999999999",
      message: "Visual Language draft is ready to explore.",
    });
    const staleData = readyWorkspace();
    staleData.stages = {
      ART_DIRECTION: "AVAILABLE",
      KEY_VISUALS: "STALE",
      MOODBOARD: "STALE",
    };
    staleData.artDirections[0]!.status = "STALE";
    staleData.artDirections[0]!.staleReason = "FOUNDATION_SNAPSHOT_STALE";
    staleData.artDirections[0]!.staleAt = "2026-08-24T07:00:00.000Z";

    render(<VisualDevelopmentWorkspace data={staleData} />);

    expect(
      screen.getByRole("button", { name: "Try a different direction" }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Evaluate with Brain" }),
    ).toBeDisabled();
    const recovery = screen.getByRole("button", {
      name: "Develop new Visual Language",
    });
    expect(recovery).toBeEnabled();

    fireEvent.click(recovery);

    await waitFor(() =>
      expect(actionMocks.generateArtDirectionUiAction).toHaveBeenCalledWith({
        campaignId: "29342684-79dc-4072-a3ed-a218a7c65454",
        foundationSnapshotId: "11111111-1111-4111-8111-111111111111",
        request: expect.stringContaining(
          "Explore a meaningfully different Visual Language direction",
        ),
      }),
    );
    expect(
      screen.queryByRole("button", { name: "Go to Strategy" }),
    ).not.toBeInTheDocument();
  });

  it("keeps the mode switch disabled while a Visual Language evaluation is pending", async () => {
    let finishEvaluation!: (result: { ok: false; message: string }) => void;
    actionMocks.evaluateArtDirectionUiAction.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishEvaluation = resolve;
        }),
    );

    render(<VisualDevelopmentWorkspace data={readyWorkspace()} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Evaluate with Brain" }),
    );

    await waitFor(() =>
      expect(actionMocks.evaluateArtDirectionUiAction).toHaveBeenCalled(),
    );
    expect(
      screen.getByRole("tab", { name: "Brainstorm with Brain" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("tab", { name: "Evaluate with Brain" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("status", {
        name: "The Campaign Brain is evaluating Visual Language version 2",
      }),
    ).toBeInTheDocument();

    finishEvaluation({
      ok: false,
      message: "The Visual Language could not be evaluated.",
    });
    await waitFor(() =>
      expect(
        screen.getByText("The Visual Language could not be evaluated."),
      ).toBeInTheDocument(),
    );
  });

  it("recovers from a rejected Visual Language evaluation request", async () => {
    actionMocks.evaluateArtDirectionUiAction.mockRejectedValueOnce(
      new Error("transport failed"),
    );

    render(<VisualDevelopmentWorkspace data={readyWorkspace()} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Evaluate with Brain" }),
    );

    await waitFor(() =>
      expect(
        screen.getByText("The Visual Language could not be evaluated."),
      ).toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
    await waitFor(() =>
      expect(
        screen.getByRole("tab", { name: "Brainstorm with Brain" }),
      ).toBeEnabled(),
    );
  });

  it("offers Creative Development only after all three visual stages are ready", () => {
    const incomplete = readyWorkspace();
    const { rerender } = render(
      <VisualDevelopmentWorkspace data={incomplete} />,
    );
    expect(
      screen.queryByRole("link", { name: "Go to Creative Development ›" }),
    ).not.toBeInTheDocument();

    rerender(
      <VisualDevelopmentWorkspace
        data={{
          ...incomplete,
          stages: {
            ART_DIRECTION: "READY",
            KEY_VISUALS: "READY",
            MOODBOARD: "READY",
          },
        }}
      />,
    );

    expect(
      screen.getByRole("link", { name: "Go to Creative Development ›" }),
    ).toHaveAttribute(
      "href",
      "/campaign-studio/29342684-79dc-4072-a3ed-a218a7c65454/proposal-builder",
    );
  });

  it("uses one immediate-upload action for a Key Visual", async () => {
    actionMocks.uploadKeyVisualUiAction.mockResolvedValue({
      ok: true,
      id: "55555555-5555-4555-8555-555555555555",
    });
    const view = render(<VisualDevelopmentWorkspace data={readyWorkspace()} />);
    fireEvent.click(screen.getByRole("button", { name: /02Key Visual/ }));

    expect(
      screen.getByRole("button", { name: "Upload image" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Choose image" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Upload PNG")).not.toBeInTheDocument();

    const input = view.container.querySelector<HTMLInputElement>(
      'input[type="file"][accept="image/png"]',
    );
    expect(input).not.toBeNull();
    fireEvent.change(input!, {
      target: {
        files: [new File(["image"], "key-visual.png", { type: "image/png" })],
      },
    });

    await waitFor(() =>
      expect(actionMocks.uploadKeyVisualUiAction).toHaveBeenCalledTimes(1),
    );
    const form = actionMocks.uploadKeyVisualUiAction.mock
      .calls[0]?.[0] as FormData;
    expect(form.get("campaignId")).toBe("29342684-79dc-4072-a3ed-a218a7c65454");
    expect(form.get("artDirectionId")).toBe(
      "22222222-2222-4222-8222-222222222222",
    );
    expect(form.get("file")).toBeInstanceOf(File);
  });

  it("rejects an oversized Key Visual before invoking the Server Action", async () => {
    actionMocks.uploadKeyVisualUiAction.mockClear();
    const view = render(<VisualDevelopmentWorkspace data={readyWorkspace()} />);
    fireEvent.click(screen.getByRole("button", { name: /02Key Visual/ }));
    const input = view.container.querySelector<HTMLInputElement>(
      'input[type="file"][accept="image/png"]',
    );
    expect(input).not.toBeNull();

    fireEvent.change(input!, {
      target: {
        files: [
          new File([new Uint8Array(10 * 1024 * 1024 + 1)], "oversized.png", {
            type: "image/png",
          }),
        ],
      },
    });

    expect(
      await screen.findByText("PNG must be 10 MB or smaller."),
    ).toBeInTheDocument();
    expect(actionMocks.uploadKeyVisualUiAction).not.toHaveBeenCalled();
  });

  it("makes a generated Key Visual active so its alignment can be checked", async () => {
    const generatedId = "99999999-9999-4999-8999-999999999999";
    const initial = readyWorkspace();
    const generated = {
      ...initial.candidates[0]!,
      id: generatedId,
      title: "Generated Key Visual",
      evaluationState: "NOT_EVALUATED" as const,
      selectedForMoodboard: false,
      selectionVersion: 0,
    };
    actionMocks.generateKeyVisualUiAction.mockResolvedValue({
      ok: true,
      id: generatedId,
      message: "Key Visual generated.",
    });
    actionMocks.evaluateKeyVisualUiAction.mockResolvedValue({
      ok: true,
      message: "Alignment checked.",
    });

    const view = render(<VisualDevelopmentWorkspace data={initial} />);
    fireEvent.click(screen.getByRole("button", { name: /02Key Visual/ }));
    fireEvent.click(
      screen.getByRole("button", { name: "Generate Key Visual" }),
    );

    await waitFor(() =>
      expect(actionMocks.generateKeyVisualUiAction).toHaveBeenCalledWith({
        campaignId: "29342684-79dc-4072-a3ed-a218a7c65454",
        artDirectionId: "22222222-2222-4222-8222-222222222222",
      }),
    );

    view.rerender(
      <VisualDevelopmentWorkspace
        data={{ ...initial, candidates: [generated, ...initial.candidates] }}
      />,
    );

    expect(screen.getByText("Selected Key Visual")).toBeInTheDocument();
    expect(
      screen.getAllByRole("heading", { name: "Generated Key Visual" }),
    ).toHaveLength(2);
    expect(
      screen.getByRole("button", { name: "Check alignment" }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Select for Moodboard" }),
    ).toBeDisabled();
    expect(
      screen.getByText(
        "Only a Key Visual with an aligned pixel-level evaluation can be selected for the Moodboard.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Select for Moodboard" }),
    ).toHaveClass("w-full");
    expect(screen.getByRole("button", { name: "Check alignment" })).toHaveClass(
      "w-full",
    );
    expect(
      screen.getByRole("button", { name: "Generate Key Visual" }),
    ).toHaveClass("w-full");
    expect(screen.getByRole("button", { name: "Upload image" })).toHaveClass(
      "w-full",
    );

    fireEvent.click(screen.getByRole("button", { name: "Check alignment" }));
    await waitFor(() =>
      expect(actionMocks.evaluateKeyVisualUiAction).toHaveBeenCalledWith({
        campaignId: "29342684-79dc-4072-a3ed-a218a7c65454",
        candidateId: generatedId,
      }),
    );
  });

  it("wires Key Visual reflection and human multi-selection without exposing unavailable image editing", async () => {
    actionMocks.selectKeyVisualUiAction.mockResolvedValue({
      ok: true,
      message: "Selection updated.",
    });
    render(<VisualDevelopmentWorkspace data={readyWorkspace()} />);
    fireEvent.click(screen.getByRole("button", { name: /02Key Visual/ }));

    expect(screen.getAllByText("The precise reveal").length).toBeGreaterThan(0);
    expect(screen.getByText("Material signal")).toBeInTheDocument();
    expect(
      screen.queryByText(
        "Image editing is not available with the current image provider.",
      ),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Deselect from Moodboard" }),
    );
    await waitFor(() =>
      expect(actionMocks.selectKeyVisualUiAction).toHaveBeenCalledWith({
        campaignId: "29342684-79dc-4072-a3ed-a218a7c65454",
        candidateId: "33333333-3333-4333-8333-333333333333",
        selected: false,
      }),
    );
  });

  it("renders the item-based Moodboard and wires the human confirmation gate", async () => {
    actionMocks.markMoodboardReadyUiAction.mockResolvedValue({
      ok: true,
      message: "Moodboard ready.",
    });
    render(<VisualDevelopmentWorkspace data={readyWorkspace()} />);
    fireEvent.click(screen.getByRole("button", { name: /03Moodboard/ }));

    expect(
      screen.getByText("1 independently versioned item"),
    ).toBeInTheDocument();
    expect(screen.getByText("Hero aperture")).toBeInTheDocument();
    expect(screen.getByText("Selected Moodboard")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Approve for Proposal" }),
    );

    await waitFor(() =>
      expect(actionMocks.markMoodboardReadyUiAction).toHaveBeenCalledWith({
        campaignId: "29342684-79dc-4072-a3ed-a218a7c65454",
        moodboardId: "77777777-7777-4777-8777-777777777777",
      }),
    );
  });

  it("uses Key Visual-style Moodboard controls without a text composer", async () => {
    const needsAttention = readyWorkspace();
    needsAttention.moodboards[0]!.evaluationState = "NEEDS_ATTENTION";
    actionMocks.generateMoodboardUiAction.mockResolvedValue({
      ok: true,
      id: "77777777-7777-4777-8777-777777777777",
      message: "Moodboard draft is ready.",
    });
    const view = render(<VisualDevelopmentWorkspace data={needsAttention} />);
    fireEvent.click(screen.getByRole("button", { name: /03Moodboard/ }));

    expect(
      screen.queryByPlaceholderText(/Optional note/),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Generate Moodboard" }),
    ).toBeEnabled();
    expect(screen.getByRole("button", { name: "Upload image" })).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Recheck alignment" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Approve for Proposal" }),
    ).toBeDisabled();
    expect(
      screen.getByText(
        "Only a Moodboard with Strong alignment can be approved for Proposal.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Recheck alignment" }),
    ).toHaveClass("w-full");
    expect(
      screen.getByRole("button", { name: "Approve for Proposal" }),
    ).toHaveClass("w-full");
    expect(
      screen.getByRole("button", { name: "Generate Moodboard" }),
    ).toHaveClass("w-full");
    expect(screen.getByRole("button", { name: "Upload image" })).toHaveClass(
      "w-full",
    );

    fireEvent.click(screen.getByRole("button", { name: "Generate Moodboard" }));
    await waitFor(() =>
      expect(actionMocks.generateMoodboardUiAction).toHaveBeenCalledWith({
        campaignId: "29342684-79dc-4072-a3ed-a218a7c65454",
        artDirectionId: "22222222-2222-4222-8222-222222222222",
        intent: "",
      }),
    );

    actionMocks.uploadMoodboardUiAction.mockResolvedValue({
      ok: true,
      id: "77777777-7777-4777-8777-777777777777",
      message: "Moodboard uploaded.",
    });
    const input = view.container.querySelector<HTMLInputElement>(
      'input[type="file"][accept="image/png"]',
    );
    expect(input).not.toBeNull();
    fireEvent.change(input!, {
      target: {
        files: [new File(["image"], "moodboard.png", { type: "image/png" })],
      },
    });
    await waitFor(() =>
      expect(actionMocks.uploadMoodboardUiAction).toHaveBeenCalledTimes(1),
    );
    const form = actionMocks.uploadMoodboardUiAction.mock
      .calls[0]?.[0] as FormData;
    expect(form.get("campaignId")).toBe("29342684-79dc-4072-a3ed-a218a7c65454");
    expect(form.get("artDirectionId")).toBe(
      "22222222-2222-4222-8222-222222222222",
    );
    expect(form.get("file")).toBeInstanceOf(File);
  });

  it("preserves stale work and uses bounded workspace scrolling with pinned composers", () => {
    const staleData = readyWorkspace();
    staleData.stages = {
      ART_DIRECTION: "STALE",
      KEY_VISUALS: "STALE",
      MOODBOARD: "STALE",
    };
    staleData.artDirections[0]!.status = "STALE";
    staleData.artDirections[0]!.staleReason = "FOUNDATION_SNAPSHOT_STALE";
    staleData.artDirections[0]!.staleAt = "2026-08-14T07:00:00.000Z";
    staleData.candidates[0]!.status = "STALE";
    staleData.candidates[0]!.staleReason = "ART_DIRECTION_STALE";
    staleData.candidates[0]!.staleAt = "2026-08-15T07:00:00.000Z";
    staleData.moodboards[0]!.status = "STALE";
    staleData.moodboards[0]!.staleReason = "SELECTED_KEY_VISUAL_SET_CHANGED";
    staleData.moodboards[0]!.staleAt = "2026-08-16T07:00:00.000Z";

    render(<VisualDevelopmentWorkspace data={staleData} />);
    expect(
      screen.getAllByText(/The Approved Strategy changed on Aug 14/).length,
    ).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: /02Key Visual/ }));
    expect(
      screen.getAllByText(/Visual Language changed on Aug 15/).length,
    ).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: /03Moodboard/ }));
    expect(
      screen.getAllByText(/The selected Key Visuals changed on Aug 16/).length,
    ).toBeGreaterThan(0);

    const source = readFileSync(
      "features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx",
      "utf8",
    );
    expect(source).toContain("2xl:h-[calc(100dvh-17.5rem)]");
    expect(source).toContain("2xl:grid-cols-[18rem_minmax(0,1fr)_20rem]");
    expect(source).toContain('className="w-full pb-4"');
    expect(source).toContain("min-h-0 flex-1 space-y-4 overflow-y-auto");
    expect(source).toContain("shrink-0 border-t bg-card p-4");
    expect(source).toContain(
      "if (result.ok && result.id) setSelectedBoardId(result.id)",
    );
  });
});
