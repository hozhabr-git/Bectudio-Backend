import { describe, expect, it } from "vitest";

import { buildBrandImageReferenceInstructions } from "@/features/brand-assets/generation";

describe("brand pattern reference instructions", () => {
  it("requires physical environmental integration and rejects decorative overlays", () => {
    const instructions = buildBrandImageReferenceInstructions([
      {
        role: "pattern",
        name: "Brand pattern",
        mimeType: "image/png",
        base64: "UEFUVEVSTg==",
        promptHint: null,
      },
    ]);

    expect(instructions).toContain("continuous surfaces");
    expect(instructions).toContain("perspective");
    expect(instructions).toContain("lighting");
    expect(instructions).toContain("Never render it as an isolated blob");
    expect(instructions).toContain("border");
    expect(instructions).toContain("pasted overlay");
  });

  it("uses a product-size image only for the size of the product", () => {
    const instructions = buildBrandImageReferenceInstructions([
      {
        role: "reference",
        name: "product-size-1",
        mimeType: "image/jpeg",
        base64: "UEFUVEVSTg==",
        promptHint: null,
      },
    ]);

    expect(instructions).toContain("product size sample");
    expect(instructions).toContain("Observe only the size of the product");
    expect(instructions).toContain("The hand is a size guide only");
    expect(instructions).toContain("Do not copy the hand, person, scene");
  });
});
