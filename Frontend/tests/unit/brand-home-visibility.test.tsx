import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { AgentCatalogItem, AgentCatalogWorkspace } from "@/features/agents/catalog/types";
import { BrandBrainHub } from "@/features/brand-world/BrandBrainHub";
import { LocaleProvider } from "@/lib/i18n/locale-provider";

vi.mock("next/image", () => ({ default: () => null }));
vi.mock("@/features/brand-world/BrandVideoGallery", () => ({ BrandVideoGallery: () => null }));

const base: AgentCatalogWorkspace = {
  access: { brandId: "brand-a", brandName: "Brand A", membershipRole: "OWNER", planName: null },
  brainReady: true, brainReadinessMessage: "", agents: [],
};

function hub(overrides: Partial<AgentCatalogWorkspace> = {}) {
  return <LocaleProvider locale="fa"><BrandBrainHub data={null} workspace={{ ...base, ...overrides }} /></LocaleProvider>;
}

function agent(key: AgentCatalogItem["key"], displayState: AgentCatalogItem["displayState"] = "ACTIVE"): AgentCatalogItem {
  return { key, slug: key.toLowerCase(), name: key, description: "", agentId: key, entitlementId: key,
    entitlementStatus: displayState, displayState, isActivatable: false, stateMessage: "", activatedAt: null };
}

describe("brand home studio access", () => {
  it("hides unactivated services, their empty heading and connector lines", () => {
    const { container } = render(hub());
    expect(container.querySelector('a[href^="/services/"]')).toBeNull();
    expect(screen.queryByText("جهان و تجربه")).toBeNull();
    expect(container.querySelectorAll(".bw-neural-wires path")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "ورود به مغز مرکزی برند" })).toBeVisible();
  });

  it("uses the current brand's settings and removes cards when those settings change", () => {
    const { container, rerender } = render(hub({ studioVisibility: { SERVICE_ARCHITECTURE: true, SERVICE_SOCIAL_NETWORKS: true, SERVICE_METAVERSE: true } }));
    expect(screen.getByRole("link", { name: "معماری و فضا" })).toHaveAttribute("href", "/services/architecture");
    expect(screen.getByRole("link", { name: "شخصیت‌های برند" })).toHaveAttribute("href", "/services/architecture?view=characters");
    expect(screen.getByRole("link", { name: "سوشال و شبکه‌های اجتماعی" })).toBeVisible();
    expect(screen.getByRole("link", { name: "جهان و متاورس" })).toBeVisible();
    rerender(hub({ studioVisibility: { SERVICE_ARCHITECTURE: false, SERVICE_SOCIAL_NETWORKS: true } }));
    expect(container.querySelectorAll('a[href^="/services/"]')).toHaveLength(1);
    expect(screen.getByRole("link", { name: "سوشال و شبکه‌های اجتماعی" })).toBeVisible();
    rerender(hub({ access: { ...base.access, brandId: "brand-b", brandName: "Brand B" }, studioVisibility: {} }));
    expect(container.querySelector('a[href^="/services/"]')).toBeNull();
  });

  it("hides active agents and assigned studios without brand selection", () => {
    const { container } = render(hub({ agents: [agent("IMAGE_GENERATOR")], vipSkills: [{ key: "POSTER", slug: "poster", name: "Poster", service: "design", studio: true }] }));
    expect(container.querySelector('a[href^="/agents/"], a[href^="/studio/"]')).toBeNull();
  });

  it("shows active agents and assigned skills without exposing hidden, suspended or locked entries", () => {
    const { container } = render(hub({
      studioVisibility: { IMAGE_GENERATOR: true, POSTER: true, COPY: true, STORY_TELLER: true, VIDEO_GENERATOR: false, HIDDEN_SKILL: false },
      agents: [agent("IMAGE_GENERATOR"), agent("VIDEO_GENERATOR"), agent("STORY_TELLER", "SUSPENDED"), agent("CAMPAIGN_MAKER", "LOCKED_BY_PLAN"), agent("AVATAR", "LOCKED_BY_BRAIN"), agent("BEXLOGIX", "AVAILABLE"), { ...agent("DETAIL_DESIGN"), agentId: null }],
      vipSkills: [
        { key: "POSTER", slug: "poster", name: "Poster studio", service: "design", studio: true },
        { key: "COPY", slug: "copy", name: "Copy skill", service: "copy", studio: false },
        { key: "HIDDEN_SKILL", slug: "hidden", name: "Hidden skill", service: "hidden", studio: true },
        { key: "STORY_TELLER", slug: "story-override", name: "Suspended skill", service: "story", studio: true },
      ],
    }));
    const links = Array.from(container.querySelectorAll('a[href^="/agents/"], a[href^="/studio/"]'), link => link.getAttribute("href"));
    expect(links.sort()).toEqual(["/agents/copy", "/agents/image_generator", "/studio/poster"]);
  });

  it("shows a skill once when it replaces a catalog agent and keeps enabled overflow skills", () => {
    const { container } = render(hub({
      studioVisibility: Object.fromEntries(["IMAGE_GENERATOR", "SECOND", "THIRD", "FOURTH", "FIFTH"].map(key => [key, true])),
      agents: [agent("IMAGE_GENERATOR")],
      vipSkills: ["IMAGE_GENERATOR", "SECOND", "THIRD", "FOURTH", "FIFTH"].map(key => ({ key, slug: key.toLowerCase(), name: key, service: "design", studio: true })),
    }));
    expect(container.querySelector('a[href="/agents/image_generator"]')).toBeNull();
    expect(container.querySelectorAll('a[href="/studio/image_generator"]')).toHaveLength(1);
    expect(container.querySelector('.bw-hub-more a[href="/studio/fifth"]')).toBeVisible();
  });
});
