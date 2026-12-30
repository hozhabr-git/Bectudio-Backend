import type { ComponentProps, ReactNode } from "react";

import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const routeState = vi.hoisted(() => ({
  pathname: "/integrated-brand-brain/roadmap/questionnaire/company",
}));

vi.mock("next/navigation", () => ({
  usePathname: () => routeState.pathname,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    prefetch,
    onNavigate,
    ...props
  }: {
    href: string;
    children: ReactNode;
    prefetch?: boolean;
    onNavigate?: unknown;
  }) => {
    void prefetch;
    void onNavigate;
    return <a href={href} {...props}>{children}</a>;
  },
}));

vi.mock("next/image", () => ({
  default: ({
    alt,
    src,
    ...props
  }: ComponentProps<"img"> & { src: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={alt} src={src} {...props} />
  ),
}));

vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: () => false,
}));

import { Sidebar } from "@/components/app/Sidebar";
import { SidebarProvider } from "@/components/ui/sidebar";

function renderSidebar(studioVisibility: Record<string, boolean> = { IMAGE_GENERATOR: true }) {
  return render(
    <SidebarProvider>
      <Sidebar
        studioVisibility={studioVisibility}
        agents={[
          {
            key: "IMAGE_GENERATOR",
            name: "Image Generator",
            slug: "image-generator",
            state: "ACTIVE",
          },
        ]}
        email="parisa@example.com"
        fullName="Parisa"
        canAccessCampaignStudioPilot={false}
        planName="Enterprise"
        credits={0}
        aiBudget={{
          monthlyBudgetCents: null,
          spentCents: 20,
          reservedCents: 0,
          remainingCents: null,
        }}
        role="OWNER"
      />
    </SidebarProvider>,
  );
}

describe("app sidebar", () => {
  beforeEach(() => {
    routeState.pathname = "/integrated-brand-brain/roadmap/questionnaire/company";
  });

  it("uses the supplied Bextudio lockup without changing the logo dimensions", () => {
    renderSidebar();

    const logo = screen.getByAltText("Bextudio, Kanoon Iran Novin");
    expect(logo).toHaveAttribute("src", "/bextudio-logo.png");
    expect(logo).toHaveClass("aspect-[1050/303]", "object-contain");
    expect(logo).toHaveAttribute("width", "1050");
    expect(logo).toHaveAttribute("height", "303");
  });

  it("opens the brand chat from the current account brand name", () => {
    render(
      <SidebarProvider>
        <Sidebar
          agents={[]}
          brandName="Helio"
          showBrandName
          canAccessCampaignStudioPilot={false}
          credits={0}
          email="parisa@example.com"
          fullName="Parisa"
          planName="Enterprise"
          role="OWNER"
        />
      </SidebarProvider>,
    );

    expect(screen.getByRole("link", { name: "Helio" })).toHaveAttribute(
      "href",
      "/brand",
    );
  });

  it("opens the brand owner note from the sidebar", () => {
    renderSidebar();

    expect(
      screen.getByRole("link", {
        name: "Brand owner considerations in the process",
      }),
    ).toHaveAttribute(
      "href",
      "/brand-owner-note",
    );
  });

  it("shows settings while keeping documents navigation hidden", () => {
    renderSidebar();
    expect(screen.queryByRole("link", { name: "Documents" })).toBeNull();
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/settings");
  });

  it("hides the content calendar from the sidebar navigation", () => {
    renderSidebar();
    expect(screen.queryByRole("link", { name: "Content calendar" })).toBeNull();
  });

  it("opens Integrated Brand Brain from the sidebar", () => {
    renderSidebar();

    expect(
      screen.getByRole("button", { name: /Integrated Brand Brain/ }),
    ).toHaveAttribute("aria-expanded", "true");
    expect(screen.queryByRole("link", { name: "Brain info" })).toBeNull();
  });

  it("keeps the brain expanded by default on agent pages and can collapse without navigation", () => {
    routeState.pathname = "/agents/campaign-designer";
    renderSidebar();
    const trigger = screen.getByRole("button", { name: /Integrated Brand Brain/ });
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "Brand Brain" })).toBeVisible();
    expect(trigger).not.toHaveAttribute("href");
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(trigger);
    expect(screen.getByRole("link", { name: "Brand Brain" })).toBeVisible();
  });

  it.each(["nazari", "Nazari", "نظری", "Kondor", "zarifmosavar", "Vantori"])("hides the standalone %s brand link by default", brandName => {
    render(<SidebarProvider><Sidebar agents={[]} brandName={brandName} canAccessCampaignStudioPilot={false} credits={0} email="nazari@example.com" fullName="Nazari" planName="Enterprise" role="OWNER" /></SidebarProvider>);
    expect(screen.queryByRole("link", { name: brandName })).toBeNull();
    expect(screen.getByRole("button", { name: /Integrated Brand Brain/ })).toHaveAttribute("aria-expanded", "true");
  });

  it("renders direct agent page links without linking to the removed catalog page", () => {
    routeState.pathname = "/agents/image-generator";
    renderSidebar();

    expect(screen.getByRole("button", { name: /Studios/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Image Generator/ })).toHaveAttribute(
      "href",
      "/agents/image-generator",
    );
    expect(screen.queryByRole("link", { name: /^Agents$/ })).toBeNull();
  });

  it("hides unselected agents even when they are active", () => {
    renderSidebar({});
    expect(screen.queryByRole("link", { name: /Image Generator/ })).toBeNull();
  });

  it("honors brand visibility settings for agents and studio skills", () => {
    routeState.pathname = "/studio/poster";

    render(
      <SidebarProvider>
        <Sidebar
          studioVisibility={{ IMAGE_GENERATOR: true, poster: true, BEXLOGIX: false, SECURE_CHAT: false, AVATAR: false, BRAND_DIGITAL_ACTIVATION: false, DETAIL_DESIGN: false, CUSTOM_STORY_SKILL: false }}
          agents={[
            {
              key: "IMAGE_GENERATOR",
              name: "Graphic Designer",
              slug: "graphic-designer",
              state: "ACTIVE",
            },
            {
              key: "BEXLOGIX",
              name: "BexLogix",
              slug: "bexlogix",
              state: "ACTIVE",
            },
            {
              key: "SECURE_CHAT",
              name: "Secure chat",
              slug: "secure-chat",
              state: "ACTIVE",
            },
            {
              key: "AVATAR",
              name: "Brand Promoter",
              slug: "brand-promoter",
              state: "ACTIVE",
            },
            {
              key: "BRAND_DIGITAL_ACTIVATION",
              name: "Brand Digital Twin",
              slug: "brand-digital-activation",
              state: "ACTIVE",
            },
            {
              key: "CUSTOM_STORY_SKILL",
              name: "Story Teller",
              slug: "custom-story-skill",
              state: "ACTIVE",
            },
          ]}
          canAccessCampaignStudioPilot={false}
          credits={0}
          email="parisa@example.com"
          fullName="Parisa"
          planName="Enterprise"
          role="OWNER"
          studioSkills={[
            { key: "DETAIL_DESIGN", name: "Detail Design", slug: "detail-design" },
            { key: "poster", name: "Poster", slug: "poster" },
          ]}
        />
      </SidebarProvider>,
    );

    expect(screen.getByRole("link", { name: "Graphic Designer" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Poster" })).toBeInTheDocument();
    expect(screen.queryByText("BexLogix")).toBeNull();
    expect(screen.queryByText("Secure chat")).toBeNull();
    expect(screen.queryByText("Brand Promoter")).toBeNull();
    expect(screen.queryByText("Brand Digital Twin")).toBeNull();
    expect(screen.queryByText("Detail Design")).toBeNull();
    expect(screen.queryByText("Story Teller")).toBeNull();
  });

  it("hides service links until the brand admin enables them", () => {
    renderSidebar();
    expect(screen.queryByRole("link", { name: "Social & Social Networks" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Architecture" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Metaverse" })).toBeNull();
  });

  it("shows explicitly enabled client service links", () => {
    renderSidebar({ SERVICE_ARCHITECTURE: true, SERVICE_SOCIAL_NETWORKS: true, SERVICE_METAVERSE: true });

    expect(
      screen.getByRole("link", { name: "Social & Social Networks" }),
    ).toHaveAttribute("href", "/services/social-networks");
    expect(screen.getByRole("link", { name: "Architecture" })).toHaveAttribute(
      "href",
      "/services/architecture",
    );
    expect(screen.getByRole("link", { name: "Metaverse" })).toHaveAttribute(
      "href",
      "/services/metaverse",
    );
  });

  it("shows Plugin Maker, Presentation Maker, and Try skills for a development user", () => {
    render(
      <SidebarProvider>
        <Sidebar
          agents={[
            {
              key: "IMAGE_GENERATOR",
              name: "Image Generator",
              slug: "image-generator",
              state: "ACTIVE",
            },
          ]}
          brandName="development-user"
          canAccessCampaignStudioPilot={false}
          credits={0}
          email="dev@example.com"
          fullName="Dev"
          planName="Enterprise"
          role="OWNER"
          showPluginMaker
          studioVisibility={{ IMAGE_GENERATOR: true, poster: true }}
          studioSkills={[{ key: "poster", name: "Poster", slug: "poster" }]}
        />
      </SidebarProvider>,
    );

    expect(screen.getByRole("link", { name: "Bextudio home" })).toHaveAttribute(
      "href",
      "/plugin-maker",
    );
    expect(screen.getByRole("link", { name: "Plugin Maker" })).toHaveAttribute(
      "href",
      "/plugin-maker",
    );
    expect(screen.getByRole("link", { name: "Presentation Maker" })).toHaveAttribute(
      "href",
      "/presentation-maker",
    );
    expect(screen.getByRole("link", { name: "Try skills" })).toHaveAttribute(
      "href",
      "/development/try",
    );
    expect(screen.queryByRole("link", { name: /Integrated Brand Brain/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Studios/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Image Generator/ })).toHaveAttribute(
      "href",
      "/agents/image-generator",
    );
    expect(screen.getByRole("link", { name: /Poster/ })).toHaveAttribute(
      "href",
      "/studio/poster",
    );
    expect(screen.getByText("Skills")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "development-user" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Home" })).toBeNull();
  });

  it("hides plan and AI budget footer for now", () => {
    renderSidebar();

    expect(screen.queryByText("Plan")).toBeNull();
    expect(screen.queryByText("AI Budget")).toBeNull();
    expect(screen.queryByRole("link", { name: /View usage/ })).toBeNull();
  });

  it("shows Invite Member for a brand owner", () => {
    routeState.pathname = "/invitations";
    render(
      <SidebarProvider>
        <Sidebar
          agents={[]}
          canAccessCampaignStudioPilot={false}
          canManageTeam
          credits={0}
          email="owner@example.com"
          fullName="Owner"
          planName="Enterprise"
          role="OWNER"
        />
      </SidebarProvider>,
    );

    expect(screen.getByRole("link", { name: "Invite Member" })).toHaveAttribute(
      "href",
      "/invitations",
    );
  });

  it("hides Invite Member when the account cannot manage the brand team", () => {
    routeState.pathname = "/usage";
    renderSidebar();

    expect(screen.queryByRole("link", { name: "Invite Member" })).toBeNull();
    expect(screen.queryByRole("link", { name: /Usage & Budget/ })).toBeNull();
  });
});
