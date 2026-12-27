import { describe, expect, it } from "vitest";

import {
  defaultAdminLocale,
  defaultLocale,
  localeDir,
  parseAdminLocale,
  parseLocale,
} from "@/lib/i18n/config";
import { translate } from "@/lib/i18n/translate";

describe("platform locale", () => {
  it("defaults to Persian with a right-to-left layout", () => {
    expect(defaultLocale).toBe("fa");
    expect(parseLocale(undefined)).toBe("fa");
    expect(localeDir("fa")).toBe("rtl");
    expect(localeDir("en")).toBe("ltr");
  });

  it("defaults the admin panel to English independently", () => {
    expect(defaultAdminLocale).toBe("en");
    expect(parseAdminLocale(undefined)).toBe("en");
    expect(parseAdminLocale("fa")).toBe("fa");
  });

  it("translates shell labels into Persian", () => {
    expect(translate("fa", "nav.home")).toBe("خانه");
    expect(translate("fa", "nav.brandOwnerNote")).toBe(
      "ملاحضات صاحب برند در فرآیند",
    );
    expect(translate("fa", "pwa.download")).toBe("دانلود | PWA");
    expect(translate("fa", "auth.signIn")).toBe("ورود");
    expect(translate("en", "nav.home")).toBe("Home");
  });
});
