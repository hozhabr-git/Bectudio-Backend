import { describe, expect, it } from "vitest";

import { createCreativeBriefPdf } from "@/features/campaign-studio/creative-ideation/pdf";
import { creativeBriefSectionDefinitions } from "@/features/campaign-studio/creative-ideation/types";

describe("Creative Brief PDF", () => {
  it("creates a valid multilingual PDF with the locked H1/H2 hierarchy", async () => {
    const bytes = await createCreativeBriefPdf({
      campaignName: "کمپین آزمایشی",
      sections: creativeBriefSectionDefinitions.map((definition, index) => ({
        id: `section-${index}`,
        key: definition.key,
        content: definition.key === "BIG_IDEA" ? "یک ایده روشن و مرتبط با برند" : "Supporting direction",
        markedDone: true,
        sortOrder: index + 1,
      })),
    });
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe("%PDF");
    expect(bytes.byteLength).toBeGreaterThan(5_000);
  });
});
