import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { isCampaignProposalBuilderPreviewEnabled } from "@/app/%5Fdev/campaign-proposal-builder/page";
import { PresentationBuilderPreview } from "@/features/campaign-studio/proposal-builder/components/PresentationBuilderPreview";
import {
  canonicalPresentationPreviewFixture,
  presentationPreviewTemplates,
} from "@/features/campaign-studio/proposal-builder/presentation-preview-fixtures";
import { validateCanonicalPresentation } from "@/features/campaign-studio/proposal-builder/presentation-validation";

const previewSourceFiles = [
  "app/%5Fdev/campaign-proposal-builder/page.tsx",
  "features/campaign-studio/proposal-builder/presentation-preview-types.ts",
  "features/campaign-studio/proposal-builder/presentation-preview-fixtures.ts",
  "features/campaign-studio/proposal-builder/components/PresentationBuilderController.tsx",
  "features/campaign-studio/proposal-builder/components/PresentationBuilderPreview.tsx",
  "features/campaign-studio/proposal-builder/components/PresentationBuilderWorkspace.tsx",
] as const;

function previewSource() {
  return previewSourceFiles
    .map((file) => readFileSync(resolve(process.cwd(), file), "utf8"))
    .join("\n");
}

function stage(name: string) {
  const currentLabels: Record<string, string> = {
    Setup: "Execution Tracks",
    Assets: "Proposal Architecture",
    Structure: "Slide Visual Build",
    Build: "Slide Composition",
    Review: "Review",
    Publish: "Publish",
  };
  const label = currentLabels[name] ?? name;
  return screen.getByRole("tab", { name: new RegExp(`^\\d{2}${label}$`, "i") });
}

function canvasArticle() {
  const title = screen.getByTestId("slide-canvas-title");
  const canvas = title.closest("article");
  if (!canvas) throw new Error("Expected the slide title inside a canvas article.");
  return canvas;
}

describe("development Proposal Builder preview", () => {
  let createObjectUrl: ReturnType<typeof vi.fn>;
  let revokeObjectUrl: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    let objectUrlSequence = 0;
    createObjectUrl = vi.fn(() => `blob:preview-${++objectUrlSequence}`);
    revokeObjectUrl = vi.fn();
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: createObjectUrl,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: revokeObjectUrl,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("is enabled only in development and keeps the page-level notFound guard", () => {
    expect(isCampaignProposalBuilderPreviewEnabled("development")).toBe(true);
    expect(isCampaignProposalBuilderPreviewEnabled("production")).toBe(false);
    expect(isCampaignProposalBuilderPreviewEnabled("test")).toBe(false);
    expect(isCampaignProposalBuilderPreviewEnabled(undefined)).toBe(false);

    const route = readFileSync(
      resolve(process.cwd(), "app/%5Fdev/campaign-proposal-builder/page.tsx"),
      "utf8",
    );
    expect(route).toMatch(/notFound\(\)/);
    expect(route).toMatch(/NODE_ENV/);
  });

  it("keeps preview code isolated from Supabase, OpenAI, secrets and chat UI", () => {
    const source = previewSource();
    expect(source).not.toMatch(/@supabase|lib\/supabase|createClient\(/i);
    expect(source).not.toMatch(/\bopenai\b|OPENAI_API_KEY/i);
    expect(source).not.toMatch(/SUPABASE_SERVICE_ROLE_KEY|service-role/i);
    expect(source).not.toMatch(/ChatComposer|chat-composer|message thread/i);
  });

  it("renders exactly six directly accessible workflow stages", () => {
    render(<PresentationBuilderPreview />);

    expect(screen.getAllByRole("tab")).toHaveLength(6);
    for (const label of ["Execution Tracks", "Proposal Architecture", "Slide Visual Build", "Slide Composition", "Review", "Publish"]) {
      expect(stage(label)).toBeVisible();
    }
  });

  it("updates template state and renders distinct 16:9 and 4:3 canvas ratios", async () => {
    const user = userEvent.setup();
    render(<PresentationBuilderPreview />);

    expect(canvasArticle()).toHaveAttribute("data-aspect-ratio", "16:9");
    expect(canvasArticle()).toHaveAttribute("data-selected-template", "bextudio-standard");

    await user.click(screen.getByRole("button", { name: /Executive Minimal/i }));

    expect(canvasArticle()).toHaveAttribute("data-aspect-ratio", "4:3");
    expect(canvasArticle()).toHaveAttribute("data-selected-template", "executive-minimal");
    expect(screen.getByRole("button", { name: /Executive Minimal/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("creates and revokes local logo object URLs without a network request", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const view = render(<PresentationBuilderPreview />);
    const input = screen.getByLabelText("Choose Brand logo");
    const firstLogo = new File(["first"], "northstar.png", { type: "image/png" });
    const secondLogo = new File(["second"], "northstar-alt.webp", {
      type: "image/webp",
    });

    fireEvent.change(input, { target: { files: [firstLogo] } });
    expect(createObjectUrl).toHaveBeenCalledWith(firstLogo);
    expect(screen.getByAltText("Brand logo local preview")).toHaveAttribute(
      "src",
      "blob:preview-1",
    );
    fireEvent.change(input, { target: { files: [secondLogo] } });
    expect(revokeObjectUrl).toHaveBeenCalledWith("blob:preview-1");
    expect(fetchSpy).not.toHaveBeenCalled();

    view.unmount();
    expect(revokeObjectUrl).toHaveBeenCalledWith("blob:preview-2");
    vi.unstubAllGlobals();
  });

  it("keeps the three asset library distinctions and presentation-only warning visible", async () => {
    const user = userEvent.setup();
    render(<PresentationBuilderPreview />);
    await user.click(stage("Assets"));

    expect(screen.getByRole("tab", { name: /Finalized Campaign Assets/i })).toBeVisible();
    expect(screen.getByRole("tab", { name: /Brand Assets/i })).toBeVisible();
    expect(screen.getByRole("tab", { name: /Proposal Uploads/i })).toBeVisible();
    await user.click(screen.getByRole("tab", { name: /Proposal Uploads/i }));
    expect(screen.getByText(/not approved Campaign Assets/i)).toBeVisible();
    expect(screen.getAllByText("Market Momentum Chart").length).toBeGreaterThan(0);
  });

  it("reorders, duplicates and removes slides while preserving canonical order", async () => {
    const user = userEvent.setup();
    render(<PresentationBuilderPreview />);
    await user.click(stage("Structure"));

    const outline = screen.getByRole("list", { name: "Proposal outline" });
    expect(within(outline).getAllByRole("listitem")).toHaveLength(12);
    await user.click(screen.getByRole("button", { name: "Move slide 1 down" }));
    expect(
      within(within(outline).getAllByRole("listitem")[0]).getByDisplayValue(
        "حرکت زیاد است؛ پیشرفت کم حس می‌شود",
      ),
    ).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Duplicate slide 1" }));
    expect(within(outline).getAllByRole("listitem")).toHaveLength(13);
    expect(screen.getByDisplayValue(/Copy$/)).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Delete slide 2" }));
    expect(within(outline).getAllByRole("listitem")).toHaveLength(12);

    const rows = within(outline).getAllByRole("listitem");
    rows.forEach((row, index) => {
      expect(row).toHaveAttribute("data-slide-order", String(index + 1));
    });
  });

  it("updates the build canvas from the slide inspector and supports RTL rendering", async () => {
    const user = userEvent.setup();
    render(<PresentationBuilderPreview />);

    const direction = screen.getByLabelText("Text direction");
    await user.selectOptions(direction, "RTL");
    await user.click(stage("Build"));
    expect(canvasArticle()).toHaveAttribute("dir", "rtl");

    const titleInput = screen.getByLabelText("Slide title");
    await user.clear(titleInput);
    await user.type(titleInput, "نسخه تازه برای Client Review");
    expect(screen.getByTestId("slide-canvas-title")).toHaveTextContent(
      "نسخه تازه برای Client Review",
    );
  });

  it("focuses the correct slide when a review issue is selected", async () => {
    const user = userEvent.setup();
    const view = render(<PresentationBuilderPreview />);
    await user.click(stage("Review"));
    await user.click(
      screen.getByRole("button", { name: /Creative territory evidence is limited/i }),
    );

    expect(view.container.querySelector("[data-focused-slide]"))?.toHaveAttribute(
      "data-focused-slide",
      "fixture-slide-8",
    );
    expect(canvasArticle()).toHaveAttribute(
      "data-slide-title",
      "Utility can feel optimistic",
    );
  });

  it("keeps publish, export and share actions visibly preview-only", async () => {
    const user = userEvent.setup();
    const view = render(<PresentationBuilderPreview />);
    await user.click(stage("Publish"));

    expect(
      screen.getByText("Preview only — publishing and export are not connected."),
    ).toBeVisible();
    for (const name of ["Publish HTML", "Export PPTX", "Copy link", "Revoke", "Create link"]) {
      expect(screen.getByRole("button", { name })).toBeDisabled();
    }
    expect(view.container.querySelector("a[href]")).toBeNull();
    expect(view.container.textContent).not.toMatch(/https?:\/\//i);
    expect(
      [...view.container.querySelectorAll("input, select")].some((element) =>
        (element as HTMLInputElement).value?.match(/https?:\/\//i),
      ),
    ).toBe(false);
  });

  it("ships a URL-free canonical fixture that passes the existing validator", () => {
    const standardTemplate = presentationPreviewTemplates[0];
    expect(
      validateCanonicalPresentation(
        canonicalPresentationPreviewFixture,
        standardTemplate,
      ),
    ).toEqual(expect.objectContaining({ valid: true }));
    expect(JSON.stringify(canonicalPresentationPreviewFixture)).not.toMatch(
      /(?:data|blob|file|https?):|;base64,|signed[-_ ]?url/i,
    );
  });
});
