import "server-only";

import {
  isImageAspectRatioId,
  type ImageAspectRatioId,
} from "@/lib/openrouter/models";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * A Creative Asset type. The set of types is operational data, not a contract:
 * types are added, renamed and retired without a deploy, so nothing in the
 * codebase may hard-code the list or switch on individual keys.
 */
export type CreativeAssetKind = "TEXT" | "IMAGE";

export type CreativeAssetType = {
  key: string;
  label: string;
  kind: CreativeAssetKind;
  guidance: string;
  defaultTouchpoint: string;
  sortOrder: number;
  /** Canvas shape this type is composed for. Meaningless for TEXT types. */
  aspectRatio: ImageAspectRatioId;
};

type CatalogRow = Record<string, unknown>;

/**
 * Reads the whole row rather than naming columns.
 *
 * Naming a column that a database has not been migrated to yet fails the query
 * outright with Postgres 42703 and takes the entire workspace down, which makes
 * the order of a deploy and a migration load-bearing. A catalog of a dozen rows
 * costs nothing to read whole, and a column this code has not met yet simply
 * falls back to its default below.
 */
function selectAll() {
  return createAdminClient().from("campaign_creative_asset_types").select("*");
}

/**
 * A catalog row is edited by operators, so an unrecognised or absent shape
 * falls back to "auto" rather than failing the whole workspace.
 */
function coerceCatalogAspectRatio(value: unknown): ImageAspectRatioId {
  return isImageAspectRatioId(value) ? value : "auto";
}

function toCreativeAssetType(row: CatalogRow): CreativeAssetType {
  return {
    key: String(row.key),
    label: String(row.label),
    kind: row.kind === "TEXT" ? "TEXT" : "IMAGE",
    guidance: typeof row.guidance === "string" ? row.guidance : "",
    defaultTouchpoint: String(row.default_touchpoint),
    sortOrder: typeof row.sort_order === "number" ? row.sort_order : 0,
    aspectRatio: coerceCatalogAspectRatio(row.aspect_ratio),
  };
}

export async function listCreativeAssetTypes(): Promise<CreativeAssetType[]> {
  const { data, error } = await selectAll()
    .eq("is_active", true)
    .order("sort_order", { ascending: true });
  if (error) throw error;
  return (data ?? []).map(toCreativeAssetType);
}

export async function getCreativeAssetType(key: string) {
  const { data, error } = await selectAll()
    .eq("key", key)
    .eq("is_active", true)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return toCreativeAssetType(data);
}
