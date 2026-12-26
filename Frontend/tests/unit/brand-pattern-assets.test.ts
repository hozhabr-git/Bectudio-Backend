import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  selectPatternAssetsForMentions,
  selectPatternAssetsForPrompt,
} from "@/features/brand-assets/selection";
import type { BrandPatternAsset } from "@/features/brand-assets/types";

function pattern(
  id: string,
  values: Partial<BrandPatternAsset> = {},
): BrandPatternAsset {
  return {
    id,
    brand_id: "brand-1",
    name: `Pattern ${id}`,
    image_path: `${id}.png`,
    prompt_hint: null,
    trigger_terms: [],
    is_active: true,
    ...values,
  };
}

describe("brand pattern library", () => {
  it("stores many official pattern files instead of a single replacement slot", () => {
    const migration = readFileSync(
      resolve(
        process.cwd(),
        "supabase/migrations/20261010124500_brand_pattern_assets.sql",
      ),
      "utf8",
    );
    expect(migration).toContain(
      "create table if not exists public.brand_pattern_assets",
    );
    expect(migration).toContain("force row level security");
    expect(migration).toContain(
      "revoke all on table public.brand_pattern_assets from anon, authenticated",
    );
    expect(migration).toContain("from public.brands");
    expect(migration).toContain("brands.pattern_path");
  });

  it("selects named pattern files and keeps extra files when @pattern is used", () => {
    const stripe = pattern("stripe", { name: "Stripe" });
    const tile = pattern("tile", { name: "Tile", trigger_terms: ["mosaic"] });
    expect(selectPatternAssetsForPrompt([stripe, tile], "use the mosaic wall")).toEqual([
      tile,
    ]);
    expect(
      selectPatternAssetsForMentions([stripe, tile], "@Stripe and @pattern", 8).map(
        (asset) => asset.name,
      ),
    ).toEqual(["Stripe", "Tile"]);
  });

  it("lets admin publish multiple pattern files and edit characters and products", () => {
    const actions = readFileSync(
      resolve(process.cwd(), "features/admin/brand-assets/actions.ts"),
      "utf8",
    );
    const panel = readFileSync(
      resolve(
        process.cwd(),
        "features/admin/brand-assets/components/BrandAssetPanel.tsx",
      ),
      "utf8",
    );
    expect(actions).toContain("const maxAssetBytes = 10 * 1024 * 1024");
    expect(actions).toContain(".getAll(\"image\")");
    expect(actions).toContain("createBrandPatternAssetAction");
    expect(actions).toContain("updateBrandProductAssetAction");
    expect(actions).toContain("updateBrandCharacterAssetAction");
    expect(actions).toContain("updateBrandPatternAssetAction");
    expect(panel).toContain("multiple");
    expect(panel).toContain("Publish patterns");
    expect(panel).toContain("Edit {kind}");
    expect(panel).toContain("updateBrandProductAssetAction");
    expect(panel).toContain("updateBrandCharacterAssetAction");
  });
});
