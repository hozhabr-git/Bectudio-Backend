import { describe, expect, it } from "vitest";

import {
  defaultLocale,
  localeDir,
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

  it("translates shell labels into Persian", () => {
    expect(translate("fa", "nav.home")).toBe("خانه");
    expect(translate("fa", "auth.signIn")).toBe("ورود");
    expect(translate("en", "nav.home")).toBe("Home");
  });
});
