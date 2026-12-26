import { describe, expect, it } from "vitest";

import { resolveGptImage2Size } from "@/lib/openrouter/models";

describe("resolveGptImage2Size", () => {
  it("lets the provider decide when no shape is requested", () => {
    expect(resolveGptImage2Size(undefined)).toBe("auto");
    expect(resolveGptImage2Size("auto")).toBe("auto");
  });

  it("resolves wide shapes to the landscape canvas", () => {
    expect(resolveGptImage2Size("16:9")).toBe("1536x1024");
    expect(resolveGptImage2Size("3:2")).toBe("1536x1024");
    expect(resolveGptImage2Size("21:9")).toBe("1536x1024");
  });

  it("resolves tall shapes to the portrait canvas", () => {
    expect(resolveGptImage2Size("9:16")).toBe("1024x1536");
    expect(resolveGptImage2Size("2:3")).toBe("1024x1536");
    expect(resolveGptImage2Size("4:5")).toBe("1024x1536");
  });

  it("keeps a square request square", () => {
    expect(resolveGptImage2Size("1:1")).toBe("1024x1024");
  });

  it("refuses shapes it cannot parse instead of guessing", () => {
    expect(resolveGptImage2Size("nonsense" as never)).toBe("auto");
    expect(resolveGptImage2Size("1:0" as never)).toBe("auto");
  });

  it("separates the Landing Page shape from the Key Visual shape", () => {
    // The regression this whole change exists for: both used to render 16:9.
    expect(resolveGptImage2Size("9:16")).not.toBe(resolveGptImage2Size("16:9"));
  });
});
