import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getPublicCampaignPresentation: vi.fn(),
  getPublicProposalWorkflow: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock(
  "@/features/campaign-studio/proposal-builder/presentation-persistence",
  () => ({
    getPublicCampaignPresentation: mocks.getPublicCampaignPresentation,
  }),
);

vi.mock(
  "@/features/campaign-studio/proposal-builder/proposal-workflow",
  () => ({
    getPublicProposalWorkflow: mocks.getPublicProposalWorkflow,
  }),
);

import PublicPresentationPage from "@/app/p/[token]/page";

describe("public proposal composition", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getPublicCampaignPresentation.mockResolvedValue(null);
    mocks.getPublicProposalWorkflow.mockResolvedValue({
      brandLogoUrl: "https://assets.example/brand.png",
      brandName: "Northstar",
      kanoonLogoUrl: "https://assets.example/kanoon.png",
      slides: [
        {
          body: "A focused campaign story.",
          id: "slide-1",
          narrativeRole: "Opening",
          title: "Move with confidence",
          visualUrl: "https://assets.example/visual.png",
        },
      ],
    });
  });

  it("lets the visual set the slide height above equal logo slots", async () => {
    const view = render(
      await PublicPresentationPage({
        params: Promise.resolve({ token: "public-token" }),
      }),
    );

    const article = view.container.querySelector("article");
    const visual = view.container.querySelector<HTMLImageElement>(
      'img[src="https://assets.example/visual.png"]',
    );
    const visualFrame = visual?.parentElement;
    const footer = view.container.querySelector("footer");
    const agencyLogo = screen.getByAltText("Kanoon Iran Novin");
    const brandLogo = screen.getByAltText("Northstar logo");

    expect(article).not.toHaveClass("aspect-video");
    expect(visualFrame).not.toHaveClass("aspect-video");
    expect(visual).toHaveClass("h-auto", "w-full");
    expect(visual).not.toHaveClass("object-cover");
    expect(footer?.previousElementSibling).toBe(visualFrame);
    expect(agencyLogo).toHaveClass("h-full", "w-full", "object-contain");
    expect(brandLogo).toHaveClass(
      "h-full",
      "w-full",
      "object-contain",
    );
    expect(agencyLogo.parentElement).toHaveClass("h-8", "sm:h-10");
    expect(brandLogo.parentElement).toHaveClass("h-8", "sm:h-10");
    expect(brandLogo).not.toHaveClass("scale-[1.68]");
  });
});
