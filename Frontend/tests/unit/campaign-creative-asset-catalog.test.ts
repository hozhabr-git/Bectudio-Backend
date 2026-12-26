import { beforeEach, describe, expect, it, vi } from "vitest";

const selectSpy = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ from: () => ({ select: selectSpy }) }),
}));

import {
  getCreativeAssetType,
  listCreativeAssetTypes,
} from "@/features/campaign-studio/proposal-builder/creative-asset-catalog";

const baseRow = {
  key: "LANDING_PAGE",
  label: "Landing Page",
  kind: "IMAGE",
  guidance: "The campaign landing experience.",
  default_touchpoint: "DIGITAL",
  sort_order: 13,
};

function listResult(rows: unknown[]) {
  return {
    eq: () => ({ order: () => Promise.resolve({ data: rows, error: null }) }),
  };
}

function singleResult(row: unknown) {
  return {
    eq: () => ({
      eq: () => ({ maybeSingle: () => Promise.resolve({ data: row, error: null }) }),
    }),
  };
}

beforeEach(() => {
  selectSpy.mockReset();
});

describe("Creative Asset catalog", () => {
  it("reads the whole row so an unmigrated column cannot take the workspace down", async () => {
    // Naming columns is what produced Postgres 42703 when the catalog gained
    // aspect_ratio before the database had it.
    selectSpy.mockReturnValue(listResult([baseRow]));
    await listCreativeAssetTypes();

    expect(selectSpy).toHaveBeenCalledWith("*");
  });

  it("defaults the canvas shape when the column is absent", async () => {
    selectSpy.mockReturnValue(listResult([baseRow]));

    const [type] = await listCreativeAssetTypes();

    expect(type.aspectRatio).toBe("auto");
    expect(type.key).toBe("LANDING_PAGE");
  });

  it("carries the catalog's canvas shape when the column is present", async () => {
    selectSpy.mockReturnValue(
      listResult([{ ...baseRow, aspect_ratio: "9:16" }]),
    );

    const [type] = await listCreativeAssetTypes();

    expect(type.aspectRatio).toBe("9:16");
  });

  it("falls back to auto on a shape no image provider understands", async () => {
    selectSpy.mockReturnValue(
      listResult([{ ...baseRow, aspect_ratio: "banana" }]),
    );

    const [type] = await listCreativeAssetTypes();

    expect(type.aspectRatio).toBe("auto");
  });

  it("resolves a single type the same way", async () => {
    selectSpy.mockReturnValue(singleResult({ ...baseRow, aspect_ratio: "1:1" }));

    const type = await getCreativeAssetType("LANDING_PAGE");

    expect(selectSpy).toHaveBeenCalledWith("*");
    expect(type?.aspectRatio).toBe("1:1");
  });

  it("returns null for a type that is not in the catalog", async () => {
    selectSpy.mockReturnValue(singleResult(null));

    expect(await getCreativeAssetType("RETIRED")).toBeNull();
  });
});
