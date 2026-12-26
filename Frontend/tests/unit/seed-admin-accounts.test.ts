import { describe, expect, it } from "vitest";

import {
  fullNameForEmail,
  parseSeedAccounts,
  roleForEmail,
} from "../../scripts/seed-admin.mjs";

describe("seed login accounts", () => {
  it("gives owner and admin addresses the platform owner role", () => {
    expect(roleForEmail("qa-owner-01@bextudio.test")).toBe("PLATFORM_OWNER");
    expect(roleForEmail("qa-admin@bextudio.test")).toBe("PLATFORM_OWNER");
    expect(roleForEmail("campaign@bextudio.com")).toBe("REGISTERED_USER");
  });

  it("builds a display name from the mailbox name", () => {
    expect(fullNameForEmail("qa-owner-01@bextudio.test")).toBe("Qa Owner 01");
  });

  it("reads email and password pairs from the env value", () => {
    expect(
      parseSeedAccounts(
        "qa-owner-01@bextudio.test|Bextudio-QA-01!2026, qa-admin@bextudio.test|Bextudio-Admin-QA!2026",
      ),
    ).toEqual([
      {
        email: "qa-owner-01@bextudio.test",
        password: "Bextudio-QA-01!2026",
        fullName: "Qa Owner 01",
        globalRole: "PLATFORM_OWNER",
      },
      {
        email: "qa-admin@bextudio.test",
        password: "Bextudio-Admin-QA!2026",
        fullName: "Qa Admin",
        globalRole: "PLATFORM_OWNER",
      },
    ]);
  });
});
