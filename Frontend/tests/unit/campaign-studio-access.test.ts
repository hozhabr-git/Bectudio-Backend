import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`REDIRECT:${path}`);
  }),
}));

vi.mock("@/features/auth/queries", () => ({
  requireUserProfile: vi.fn(),
}));

vi.mock("@/features/access/queries", () => ({
  getBrandAccessSummaryForProfile: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(),
}));

import { redirect } from "next/navigation";
import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import { requireUserProfile } from "@/features/auth/queries";
import {
  canAccessCampaignStudioPilot,
  requireCampaignStudioPilotUser,
  resolveCampaignStudioNavigationAccess,
} from "@/features/campaign-studio/access";
import { createAdminClient } from "@/lib/supabase/admin";

const mockedRequireUserProfile = vi.mocked(requireUserProfile);
const mockedBrandAccess = vi.mocked(getBrandAccessSummaryForProfile);
const mockedCreateAdminClient = vi.mocked(createAdminClient);
const mockedRedirect = vi.mocked(redirect);

function mockAssignmentLookup({
  agentId = "agent-campaign-studio",
  membershipId = "membership-1",
  isEnabled = true,
}: {
  agentId?: string | null;
  membershipId?: string | null;
  isEnabled?: boolean | null;
} = {}) {
  const results: Record<string, { data: unknown; error: null }> = {
    agents: { data: agentId ? { id: agentId } : null, error: null },
    brand_memberships: {
      data: membershipId ? { id: membershipId } : null,
      error: null,
    },
    user_agent_overrides: {
      data: isEnabled === null ? null : { is_enabled: isEnabled },
      error: null,
    },
  };

  mockedCreateAdminClient.mockReturnValue({
    from: (table: string) => {
      const builder = {
        select: () => builder,
        eq: () => builder,
        maybeSingle: async () => results[table] ?? { data: null, error: null },
      };
      return builder;
    },
  } as never);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Campaign Studio Pilot access", () => {
  it("resolves platform-owner visibility without a user assignment", () => {
    expect(
      canAccessCampaignStudioPilot({ global_role: "PLATFORM_OWNER" }),
    ).toBe(true);
    expect(
      canAccessCampaignStudioPilot({ global_role: "REGISTERED_USER" }),
    ).toBe(false);
  });

  it("shows Campaign Studio navigation when the current brand assignment is enabled", async () => {
    mockAssignmentLookup({ isEnabled: true });

    await expect(
      resolveCampaignStudioNavigationAccess({
        profile: { id: "profile-member", global_role: "REGISTERED_USER" },
        brandId: "brand-1",
      }),
    ).resolves.toBe(true);
  });

  it("hides Campaign Studio navigation when the assignment is disabled", async () => {
    mockAssignmentLookup({ isEnabled: false });

    await expect(
      resolveCampaignStudioNavigationAccess({
        profile: { id: "profile-member", global_role: "REGISTERED_USER" },
        brandId: "brand-1",
      }),
    ).resolves.toBe(false);
  });

  it("allows a platform owner without checking an assignment", async () => {
    const authorized = {
      user: { id: "auth-owner" },
      profile: { id: "profile-owner", global_role: "PLATFORM_OWNER" },
    };
    mockedRequireUserProfile.mockResolvedValue(authorized as never);

    await expect(
      requireCampaignStudioPilotUser("/campaign-studio"),
    ).resolves.toEqual(authorized);
    expect(mockedCreateAdminClient).not.toHaveBeenCalled();
  });

  it("allows a brand member with Campaign Studio enabled", async () => {
    const member = {
      user: { id: "auth-member" },
      profile: { id: "profile-member", global_role: "REGISTERED_USER" },
    };
    mockedRequireUserProfile.mockResolvedValue(member as never);
    mockedBrandAccess.mockResolvedValue({
      status: "ACTIVE_ACCESS",
      brandId: "brand-1",
    } as never);
    mockAssignmentLookup({ isEnabled: true });

    await expect(
      requireCampaignStudioPilotUser("/campaign-studio"),
    ).resolves.toEqual(member);
  });

  it("does not convert an ordinary authenticated user into a Pilot user", async () => {
    mockedRequireUserProfile.mockResolvedValue({
      user: { id: "auth-member" },
      profile: { id: "profile-member", global_role: "REGISTERED_USER" },
    } as never);
    mockedBrandAccess.mockResolvedValue({
      status: "ACTIVE_ACCESS",
      brandId: "brand-1",
    } as never);
    mockAssignmentLookup({ isEnabled: false });

    await expect(
      requireCampaignStudioPilotUser("/campaign-studio"),
    ).rejects.toThrow("REDIRECT:/home");
    expect(mockedRedirect).toHaveBeenCalledWith("/home");
  });
});
