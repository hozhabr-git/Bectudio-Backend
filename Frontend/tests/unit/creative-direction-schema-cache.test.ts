import { describe, expect, it, vi } from "vitest";

describe("Creative Direction schema compatibility cache", () => {
  it("remembers the legacy approved-column result for the process lifetime", async () => {
    vi.resetModules();
    const compatibility = await import(
      "@/features/campaign-studio/creative-ideation/direction-schema-compat"
    );

    expect(compatibility.preferredDirectionReadColumns()).toBe(
      compatibility.approvedDirectionColumns,
    );
    expect(
      compatibility.recordDirectionReadSchemaResult({
        code: "42703",
        message:
          'column campaign_creative_directions.approved_at does not exist',
      }),
    ).toBe(true);
    expect(compatibility.preferredDirectionReadColumns()).toBe(
      compatibility.legacyDirectionColumns,
    );

    compatibility.recordDirectionReadSchemaResult(null);
    expect(compatibility.preferredDirectionReadColumns()).toBe(
      compatibility.legacyDirectionColumns,
    );
  });
});
