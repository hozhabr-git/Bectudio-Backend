import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  resolve(process.cwd(), "features/admin/brand-icons/actions.ts"),
  "utf8",
);
const previewSource = readFileSync(
  resolve(
    process.cwd(),
    "features/admin/brand-icons/components/BrandIconRow.tsx",
  ),
  "utf8",
);

describe("brand logo upload", () => {
  it("keeps the master and creates a bounded customer-navigation derivative", () => {
    expect(source).toContain("const maxLogoBytes = 12 * 1024 * 1024");
    expect(source).toContain("logo_source_path: sourcePath");
    expect(source).toContain("width: optimizedLogoEdge");
    expect(source).toContain("height: optimizedLogoEdge");
    expect(source).toContain("withoutEnlargement: true");
  });

  it("does not corrupt a signed master-logo URL with a second query marker", () => {
    expect(previewSource).toContain("src={iconUrl}");
    expect(previewSource).not.toContain("?v=${cacheKey}");
  });
});
