import type { ComponentProps, ReactNode } from "react";

import { render, screen } from "@testing-library/react";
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
    ...props
  }: {
    href: string;
    children: ReactNode;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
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

function renderSidebar() {
  return render(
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

  it("opens Integrated Brand Brain from the sidebar", () => {
    renderSidebar();

    expect(
      screen.getByRole("link", { name: /Integrated Brand Brain/ }),
    ).toHaveAttribute("href", "/integrated-brand-brain");
    expect(screen.queryByRole("link", { name: "Brain info" })).toBeNull();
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

  it("hides disabled customer agents and studio skills", () => {
    routeState.pathname = "/studio/poster";

    render(
      <SidebarProvider>
        <Sidebar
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

  it("shows the new client service links", () => {
    renderSidebar();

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
    expect(screen.getByRole("link", { name: /Usage & Budget/ })).toBeInTheDocument();
  });
});
