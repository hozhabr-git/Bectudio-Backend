import { describe, expect, it } from "vitest";

import { withTemporaryEnv } from "@/tests/helpers/env";

import { selectSkillLine } from "@/features/agents/skills/line";
import {
  authCookieDomain,
  brandHostSlug,
  brandLoginUrl,
  filterMembershipsForTenant,
  tenantHostLabel,
  tenantSlugFromHost,
} from "@/features/tenant/host";

describe("brand skill hosts", () => {
  it("reads a brand label from the host", () => {
    expect(tenantSlugFromHost("vantori.bextudio.com")).toBe("vantori");
    expect(tenantSlugFromHost("vantori.bextudio.com:443")).toBe("vantori");
    expect(tenantSlugFromHost("vantori.localhost:3000")).toBe("vantori");
    expect(tenantSlugFromHost("www.bextudio.com")).toBeNull();
    expect(tenantSlugFromHost("bextudio.com")).toBeNull();
    expect(tenantSlugFromHost("localhost:3000")).toBeNull();
    expect(tenantSlugFromHost("admin.bextudio.com")).toBeNull();
  });

  it("matches a brand name to its host and keeps other brands out", () => {
    expect(brandHostSlug("Vantori")).toBe("vantori");
    expect(tenantHostLabel("vantori")).toContain("vantori.");
    const memberships = [
      { brandName: "Vantori", brandId: "v" },
      { brandName: "Kondor", brandId: "k" },
    ];
    expect(filterMembershipsForTenant(memberships, "vantori")).toEqual([
      memberships[0],
    ]);
    expect(filterMembershipsForTenant(memberships, null)).toEqual(memberships);
    expect(filterMembershipsForTenant(memberships, "missing")).toEqual([]);
  });

  it("sends a general brand to its subdomain the same way as a VIP brand", () => {
    withTemporaryEnv({ NEXT_PUBLIC_TENANT_ROOT_DOMAIN: "bextudio.com" }, () => {
      expect(
        brandLoginUrl({
          brandName: "Acme General",
          currentOrigin: "https://app.bextudio.com",
          nextPath: "/home",
        }),
      ).toBe("https://acme-general.bextudio.com/home");
      expect(
        brandLoginUrl({
          brandName: "Vantori",
          currentOrigin: "https://vantori.bextudio.com",
          nextPath: "/home",
        }),
      ).toBeNull();
      expect(authCookieDomain("app.bextudio.com")).toBe(".bextudio.com");
      expect(authCookieDomain("acme-general.bextudio.com")).toBe(".bextudio.com");
      expect(authCookieDomain("127.0.0.1:3000")).toBeUndefined();
    });
  });
});

describe("vip and general skill lines", () => {
  it("keeps general until a VIP skill is assigned on that brand host", () => {
    expect(
      selectSkillLine({
        tenantSlug: null,
        brandName: "Vantori",
        assigned: true,
        generalPrompt: "general",
        vipPrompt: "vip",
      }).line,
    ).toBe("general");

    expect(
      selectSkillLine({
        tenantSlug: "vantori",
        brandName: "Vantori",
        assigned: false,
        generalPrompt: "general",
        vipPrompt: "vip",
      }),
    ).toEqual({ line: "general", prompt: "general" });

    expect(
      selectSkillLine({
        tenantSlug: "vantori",
        brandName: "Vantori",
        assigned: true,
        generalPrompt: "general",
        vipPrompt: "vip skill",
      }),
    ).toEqual({ line: "vip", prompt: "vip skill" });

    expect(
      selectSkillLine({
        tenantSlug: "kondor",
        brandName: "Vantori",
        assigned: true,
        generalPrompt: "general",
        vipPrompt: "vip skill",
      }).line,
    ).toBe("general");
  });
});
