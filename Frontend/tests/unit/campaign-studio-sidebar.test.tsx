import { readFileSync } from "node:fs";
import path from "node:path";
import type { ComponentProps, ReactNode } from "react";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const routeState = vi.hoisted(() => ({
  pathname: "/home",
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

function source(file: string) {
  return readFileSync(path.join(process.cwd(), file), "utf8");
}

function renderSidebar({
  canAccessCampaignStudioPilot,
  role = "PLATFORM_OWNER",
}: {
  canAccessCampaignStudioPilot: boolean;
  role?: string;
}) {
  return render(
    <SidebarProvider>
      <Sidebar
        agents={[
          {
            key: "CAMPAIGN_DESIGNER",
            name: "Campaign Designer",
            slug: "campaign-designer",
            state: "ACTIVE",
          },
        ]}
        aiBudget={null}
        canAccessCampaignStudioPilot={canAccessCampaignStudioPilot}
        credits={0}
        email="pilot-user.invalid"
        fullName="Pilot User"
        planName="Pilot"
        role={role}
      />
    </SidebarProvider>,
  );
}

describe("Campaign Studio main Sidebar entry", () => {
  beforeEach(() => {
    routeState.pathname = "/home";
  });

  it("shows the approved Pilot user a top-level Campaign Studio link", () => {
    renderSidebar({ canAccessCampaignStudioPilot: true });

    const campaignLink = screen.getByRole("link", {
      name: "Campaign Studio",
    });

    expect(campaignLink).toHaveAttribute("href", "/campaign-studio");
    expect(
      campaignLink.closest('[data-sidebar="menu-item"]'),
    ).not.toBeNull();
    expect(campaignLink.closest('[data-sidebar="menu-sub"]')).toBeNull();
  });

  it("puts the VIP campaign skill on /studio/campaign and leaves Campaign Designer under Studios", async () => {
    render(
      <SidebarProvider>
        <Sidebar
          agents={[
            {
              key: "CAMPAIGN_DESIGNER",
              name: "Campaign Designer",
              slug: "campaign-designer",
              state: "ACTIVE",
            },
          ]}
          aiBudget={null}
          studioSkills={[
            {
              key: "SKILLS_KONDOR_CAMPAIGN",
              name: "Campaign",
              slug: "campaign",
            },
          ]}
          canAccessCampaignStudioPilot={false}
          credits={0}
          email="pilot-user.invalid"
          fullName="Pilot User"
          planName="Pilot"
          role="CLIENT"
        />
      </SidebarProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Studio" }));
    expect(screen.getByRole("link", { name: "Campaign" })).toHaveAttribute(
      "href",
      "/studio/campaign",
    );
    expect(screen.getByRole("button", { name: /Studios/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Campaign Studio" })).toBeNull();
  });

  it("hides Campaign Studio when the server-resolved capability is false", () => {
    renderSidebar({
      canAccessCampaignStudioPilot: false,
      role: "PLATFORM_OWNER",
    });

    expect(
      screen.queryByRole("link", { name: "Campaign Studio" }),
    ).toBeNull();
  });

  it("keeps Administration and Campaign Studio Operations distinct", () => {
    renderSidebar({ canAccessCampaignStudioPilot: true });

    expect(
      screen.getByRole("button", { name: /Administration/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Campaign Studio Operations" }),
    ).toBeNull();
    expect(screen.queryByRole("link", { name: "Admin Panel" })).toBeNull();
    expect(source("components/app/Sidebar.tsx")).not.toContain(
      '<Link href="/admin">',
    );
    expect(source("components/app/Sidebar.tsx")).not.toContain(
      "/admin/campaign-studio",
    );
    expect(
      source("app/(admin)/admin/campaign-studio/page.tsx"),
    ).toContain("Campaign Studio Operations");
  });

  it("places Usage & Budget inside the Administration submenu", () => {
    routeState.pathname = "/usage";
    renderSidebar({ canAccessCampaignStudioPilot: true });

    const usageLink = screen.getByRole("link", { name: "Usage & Budget" });
    expect(usageLink).toHaveAttribute("href", "/usage");
    expect(usageLink.closest('[data-sidebar="menu-sub"]')).not.toBeNull();
  });

  it("contains no ADMIN alias or hardcoded email visibility check", () => {
    const implementation = [
      source("app/(app)/layout.tsx"),
      source("components/app/Sidebar.tsx"),
      source("features/campaign-studio/access.ts"),
    ].join("\n");

    expect(implementation).not.toContain('"ADMIN"');
    expect(implementation).not.toMatch(
      /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
    );
    expect(implementation).toContain("resolveCampaignStudioNavigationAccess");
    expect(implementation).toContain("canAccessCampaignStudioPilot(profile)");
  });
});
