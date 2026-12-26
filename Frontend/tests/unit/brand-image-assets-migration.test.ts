import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  resolve(
    process.cwd(),
    "supabase/migrations/20260824102846_brand_image_assets.sql",
  ),
  "utf8",
);

describe("brand image assets migration", () => {
  it("keeps product metadata private and constrains the storage bucket", () => {
    expect(migration).toContain("create table if not exists public.brand_product_assets");
    expect(migration).toContain("force row level security");
    expect(migration).toContain("revoke all on table public.brand_product_assets from anon, authenticated");
    expect(migration).toContain("'brand-image-assets'");
    expect(migration).toContain("array['image/png']::text[]");
  });
});
