import { describe, expect, it } from "vitest";

import {
  selectCharacterAssetsForMentions,
  selectCharacterAssetsForPrompt,
  parseProductTriggerTerms,
  selectProductAssetsForPrompt,
} from "@/features/brand-assets/selection";
import type {
  BrandCharacterAsset,
  BrandProductAsset,
} from "@/features/brand-assets/types";

function product(
  id: string,
  values: Partial<BrandProductAsset> = {},
): BrandProductAsset {
  return {
    id,
    brand_id: "brand-1",
    name: `Product ${id}`,
    sku: null,
    image_path: `${id}.png`,
    prompt_hint: null,
    trigger_terms: [],
    is_active: true,
    ...values,
  };
}

describe("brand product reference selection", () => {
  it("ranks exact SKU and multilingual triggers without sending unrelated products", () => {
    const selected = selectProductAssetsForPrompt(
      [
        product("one", {
          name: "Saffron Tea",
          sku: "TEA-01",
          trigger_terms: ["چای زعفرانی"],
        }),
        product("two", { name: "Coffee", trigger_terms: ["قهوه"] }),
      ],
      "یک شات تبلیغاتی برای چای زعفرانی TEA-01 بساز",
    );

    expect(selected.map(({ id }) => id)).toEqual(["one"]);
  });

  it("uses the only active product for a generic product request", () => {
    const selected = selectProductAssetsForPrompt(
      [product("one"), product("paused", { is_active: false })],
      "Create a premium product packshot",
    );
    expect(selected.map(({ id }) => id)).toEqual(["one"]);
  });

  it("does not guess between multiple products on an ambiguous prompt", () => {
    const selected = selectProductAssetsForPrompt(
      [product("one"), product("two")],
      "Create a premium product packshot",
    );
    expect(selected).toEqual([]);
  });

  it("does not match a trigger as a substring of an unrelated word", () => {
    const selected = selectProductAssetsForPrompt(
      [product("tea", { trigger_terms: ["tea"] })],
      "Create a steak dinner visual",
    );
    expect(selected).toEqual([]);
  });

  it("does not attach a product when the user requests only a character action", () => {
    const selected = selectProductAssetsForPrompt(
      [
        product("vantori", {
          name: "Vitamin C Ginger",
          trigger_terms: ["نوشیدنی", "ویتامین سی", "ginger"],
        }),
      ],
      "یک پوستر از آمارا در حال ورزش شدید",
    );

    expect(selected).toEqual([]);
  });

  it("normalizes, deduplicates, and caps trigger input", () => {
    expect(parseProductTriggerTerms(" قهوه,coffee,قهوه\nلاته ")).toEqual([
      "قهوه",
      "coffee",
      "لاته",
    ]);
  });
});

describe("brand character reference selection", () => {
  const character: BrandCharacterAsset = {
    id: "mascot-1",
    brand_id: "brand-1",
    name: "Raha",
    image_path: "raha.png",
    prompt_hint: null,
    trigger_terms: ["راها", "brand hero"],
    is_active: true,
  };

  it("selects a character by name or multilingual trigger", () => {
    expect(
      selectCharacterAssetsForPrompt([character], "راها کنار محصول بایستد"),
    ).toEqual([character]);
  });

  it("uses the only active character for a generic mascot request", () => {
    expect(
      selectCharacterAssetsForPrompt([character], "Add the brand mascot"),
    ).toEqual([character]);
  });

  it("does not attach a character to an unrelated prompt", () => {
    expect(
      selectCharacterAssetsForPrompt([character], "A clean product packshot"),
    ).toEqual([]);
  });

  it("selects a tagged character by @name from brand assets", () => {
    const mascot: BrandCharacterAsset = {
      id: "mascot-2",
      brand_id: "brand-1",
      name: "Mascot",
      image_path: "mascot.png",
      prompt_hint: null,
      trigger_terms: [],
      is_active: true,
    };
    expect(
      selectCharacterAssetsForMentions([mascot], "@mascot walks through a lobby"),
    ).toEqual([mascot]);
    expect(
      selectCharacterAssetsForMentions([mascot], "A clean product packshot"),
    ).toEqual([]);
  });

  it("selects admin characters named in chat without requiring @tags", () => {
    const sofia: BrandCharacterAsset = {
      id: "sofia",
      brand_id: "brand-1",
      name: "Sofia",
      image_path: "sofia.png",
      prompt_hint: null,
      trigger_terms: [],
      is_active: true,
    };
    const leo: BrandCharacterAsset = {
      id: "leo",
      brand_id: "brand-1",
      name: "Leo",
      image_path: "leo.png",
      prompt_hint: null,
      trigger_terms: [],
      is_active: true,
    };
    expect(
      selectCharacterAssetsForMentions(
        [sofia, leo],
        "sofia and leo in a cafe",
        8,
      ).map((asset) => asset.name),
    ).toEqual(["Sofia", "Leo"]);
    expect(
      selectCharacterAssetsForMentions([sofia, leo], "@Sofia with @Leo", 8).map(
        (asset) => asset.name,
      ),
    ).toEqual(["Sofia", "Leo"]);
  });
});
