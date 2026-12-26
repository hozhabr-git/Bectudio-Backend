import "server-only";

import { createHash } from "node:crypto";

import { getCurrentApplicableCampaignBrainBuild } from "@/features/campaign-studio/creative-ideation/services";
import { creativeFoundationSectionDefinitions } from "@/features/campaign-studio/creative-ideation/types";
import { createAdminClient } from "@/lib/supabase/admin";

const requiredBrainDocumentTypes = [
  "CLIENT_BRIEF",
  "RESEARCH_REPORT",
  "STRATEGIC_DIAGNOSIS",
  "CAMPAIGN_STRATEGY",
  "MEDIA_PLAN",
] as const;

const acceptableRights = new Set([
  "OWNED",
  "LICENSED",
  "CLEARED",
  "PROVIDER_TERMS",
]);

type JsonObject = Record<string, unknown>;

export type PresentationSelectedKeyVisual = {
  id: string;
  version: number;
  selectionVersion: number;
  title: string;
  assetId: string;
  visualBrief: JsonObject;
  manifestHash: string;
};

export type PresentationVisualScope = {
  campaignId: string;
  brandId: string;
  artDirection: {
    id: string;
    version: number;
    contentHash: string;
    content: JsonObject;
  };
  selectedKeyVisuals: PresentationSelectedKeyVisual[];
  moodboard: {
    id: string;
    version: number;
    manifestHash: string;
    references: Array<{
      itemId: string;
      assetId: string;
      caption: string;
      visualRationale: string;
    }>;
  };
  dependencySnapshotHash: string;
};

export type PresentationVisualScopeResult =
  | { state: "READY"; scope: PresentationVisualScope }
  | { state: "BLOCK"; code: string; message: string };

function block(code: string, message: string): PresentationVisualScopeResult {
  return { state: "BLOCK", code, message };
}

function isObject(value: unknown): value is JsonObject {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function hasProvenance(value: unknown) {
  return isObject(value) && Object.keys(value).length > 0;
}

function sameIds(left: string[], right: string[]) {
  return (
    left.length === right.length &&
    [...left].sort().every((value, index) => value === [...right].sort()[index])
  );
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const object = value as JsonObject;
  return `{${Object.keys(object)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(object[key])}`)
    .join(",")}}`;
}

function hashSnapshot(value: unknown) {
  return createHash("sha256").update(canonicalJson(value)).digest("hex");
}

/**
 * Resolves the visual inputs needed for a presentation background. This is
 * deliberately separate from Evaluator 6: presentation image generation uses
 * the approved visual system, never the execution-evaluation rule store.
 */
export async function resolvePresentationVisualScope(
  campaignId: string,
): Promise<PresentationVisualScopeResult> {
  const admin = createAdminClient();
  const applicable = await getCurrentApplicableCampaignBrainBuild(campaignId);
  if (!applicable) {
    return block(
      "PRESENTATION_VISUAL_CAMPAIGN_BRAIN_UNAVAILABLE",
      "A current Campaign Brain build is required before generating slide visuals.",
    );
  }

  const [{ data: campaign, error: campaignError }, { data: brainInputs, error: brainInputError }] =
    await Promise.all([
      admin.from("campaign_pilots").select("id,brand_id").eq("id", campaignId).maybeSingle(),
      admin
        .from("campaign_pilot_brain_build_inputs")
        .select("document_type,openai_file_id,vector_store_file_id,ingestion_status")
        .eq("brain_build_id", applicable.brain_build_id),
    ]);
  if (campaignError) throw campaignError;
  if (brainInputError) throw brainInputError;
  if (!campaign) {
    return block("PRESENTATION_VISUAL_CAMPAIGN_UNAVAILABLE", "Campaign could not be verified.");
  }
  const readyTypes = new Set(
    (brainInputs ?? [])
      .filter((row) => row.ingestion_status === "READY" && row.openai_file_id && row.vector_store_file_id)
      .map((row) => row.document_type),
  );
  if (requiredBrainDocumentTypes.some((type) => !readyTypes.has(type))) {
    return block(
      "PRESENTATION_VISUAL_CAMPAIGN_BRAIN_INCOMPLETE",
      "The approved Campaign Brain inputs are incomplete.",
    );
  }

  const { data: foundation, error: foundationError } = await admin
    .from("campaign_creative_foundation_snapshots")
    .select("id,version_number,status,brain_build_id,brain_vector_store_id,snapshot_hash")
    .eq("campaign_pilot_id", campaignId)
    .order("version_number", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (foundationError) throw foundationError;
  if (!foundation || foundation.status !== "READY" || foundation.brain_build_id !== applicable.brain_build_id || foundation.brain_vector_store_id !== applicable.vector_store_id) {
    return block(
      "PRESENTATION_VISUAL_FOUNDATION_STALE",
      "The approved creative foundation is not current for this Campaign Brain build.",
    );
  }

  const { data: foundationRows, error: foundationRowsError } = await admin
    .from("campaign_creative_foundation_snapshot_items")
    .select("section_key,content_hash")
    .eq("foundation_snapshot_id", foundation.id);
  if (foundationRowsError) throw foundationRowsError;
  const foundationHashes = new Map((foundationRows ?? []).map((row) => [row.section_key, row.content_hash]));
  if (creativeFoundationSectionDefinitions.some(({ key }) => !foundationHashes.has(key))) {
    return block(
      "PRESENTATION_VISUAL_FOUNDATION_INCOMPLETE",
      "The approved creative foundation is incomplete.",
    );
  }

  const { data: artRows, error: artError } = await admin
    .from("campaign_art_directions")
    .select("id,version,status,brain_build_id,campaign_vector_store_id,foundation_snapshot_id,foundation_snapshot_hash,content_hash,content")
    .eq("campaign_pilot_id", campaignId)
    .order("version", { ascending: false });
  if (artError) throw artError;
  const art = (artRows ?? []).find(
    (row) =>
      row.status === "READY_FOR_KEY_VISUALS" &&
      row.brain_build_id === applicable.brain_build_id &&
      row.campaign_vector_store_id === applicable.vector_store_id &&
      row.foundation_snapshot_id === foundation.id &&
      row.foundation_snapshot_hash === foundation.snapshot_hash,
  );
  if (!art || !isObject(art.content)) {
    return block(
      "PRESENTATION_VISUAL_DIRECTION_UNAVAILABLE",
      "A current approved Visual Direction is required before generating slide visuals.",
    );
  }

  const { data: keyVisualRows, error: keyVisualError } = await admin
    .from("campaign_key_visual_concepts")
    .select("id,version,selection_version,title,visual_brief,manifest_hash,asset_id,rights_status,provenance,status,selected_for_moodboard,selected_by,selected_at,art_direction_id,foundation_snapshot_id")
    .eq("campaign_pilot_id", campaignId)
    .eq("art_direction_id", art.id)
    .eq("foundation_snapshot_id", foundation.id)
    .eq("selected_for_moodboard", true)
    .order("id");
  if (keyVisualError) throw keyVisualError;
  if (!keyVisualRows?.length) {
    return block("MISSING_KEY_VISUAL_SELECTION", "A human-selected Key Visual is required before generating slide visuals.");
  }
  if (keyVisualRows.some((row) => row.status !== "ACTIVE" || !row.selected_by || !row.selected_at || row.selection_version <= 0)) {
    return block("STALE_KEY_VISUAL_SELECTION", "The selected Key Visual is no longer current.");
  }
  if (keyVisualRows.some((row) => !acceptableRights.has(row.rights_status) || !hasProvenance(row.provenance) || !isObject(row.visual_brief))) {
    return block("INVALID_KEY_VISUAL_REFERENCE", "The selected Key Visual has incomplete rights, provenance or visual data.");
  }

  const selectedAssetIds = keyVisualRows.map((row) => row.asset_id);
  const { data: visualAssets, error: visualAssetsError } = await admin
    .from("campaign_visual_assets")
    .select("id,mime_type,rights_status,provenance")
    .eq("campaign_pilot_id", campaignId)
    .in("id", selectedAssetIds);
  if (visualAssetsError) throw visualAssetsError;
  if (visualAssets?.length !== selectedAssetIds.length || visualAssets.some((asset) => asset.mime_type !== "image/png" || !acceptableRights.has(asset.rights_status) || !hasProvenance(asset.provenance))) {
    return block("INVALID_KEY_VISUAL_REFERENCE", "The selected Key Visual reference cannot be safely used for image generation.");
  }
  const selectedKeyVisuals: PresentationSelectedKeyVisual[] = keyVisualRows.map((row) => ({
    id: row.id,
    version: row.version,
    selectionVersion: row.selection_version,
    title: row.title,
    assetId: row.asset_id,
    visualBrief: row.visual_brief as JsonObject,
    manifestHash: row.manifest_hash,
  }));

  const { data: moodboardRows, error: moodboardError } = await admin
    .from("campaign_key_visual_moodboards")
    .select("id,version,status,brain_build_id,campaign_vector_store_id,foundation_snapshot_id,foundation_snapshot_hash,art_direction_id,art_direction_version,art_direction_content_hash,selected_key_visual_concept_ids,selected_key_visual_selection_versions,manifest_hash,evaluation_state,rights_status,ready_by,ready_at")
    .eq("campaign_pilot_id", campaignId)
    .order("version", { ascending: false });
  if (moodboardError) throw moodboardError;
  const selectedIds = selectedKeyVisuals.map((item) => item.id);
  const moodboard = (moodboardRows ?? []).find(
    (row) =>
      row.status === "READY_FOR_PROPOSAL" &&
      row.brain_build_id === applicable.brain_build_id &&
      row.campaign_vector_store_id === applicable.vector_store_id &&
      row.foundation_snapshot_id === foundation.id &&
      row.foundation_snapshot_hash === foundation.snapshot_hash &&
      row.art_direction_id === art.id &&
      row.art_direction_version === art.version &&
      row.art_direction_content_hash === art.content_hash &&
      sameIds(row.selected_key_visual_concept_ids, selectedIds) &&
      selectedKeyVisuals.every((item) => row.selected_key_visual_selection_versions?.[item.id] === item.selectionVersion),
  );
  if (!moodboard || !moodboard.ready_by || !moodboard.ready_at || moodboard.rights_status !== "ACCEPTABLE" || !["ALIGNED", "NEEDS_ATTENTION"].includes(moodboard.evaluation_state)) {
    return block("PRESENTATION_VISUAL_MOODBOARD_UNAVAILABLE", "A current human-confirmed Moodboard is required before generating slide visuals.");
  }

  const { data: moodboardItems, error: moodboardItemsError } = await admin
    .from("campaign_key_visual_moodboard_items")
    .select("id,asset_id,caption,visual_rationale,position")
    .eq("campaign_pilot_id", campaignId)
    .eq("moodboard_id", moodboard.id)
    .order("position");
  if (moodboardItemsError) throw moodboardItemsError;
  const moodboardAssetIds = (moodboardItems ?? [])
    .map((item) => item.asset_id)
    .filter((assetId): assetId is string => Boolean(assetId));
  if (!moodboardAssetIds.length) {
    return block(
      "PRESENTATION_VISUAL_MOODBOARD_UNAVAILABLE",
      "The approved Moodboard has no usable image reference.",
    );
  }
  const { data: moodboardAssets, error: moodboardAssetsError } = await admin
    .from("campaign_visual_assets")
    .select("id,mime_type,rights_status,provenance,storage_path")
    .eq("campaign_pilot_id", campaignId)
    .in("id", moodboardAssetIds);
  if (moodboardAssetsError) throw moodboardAssetsError;
  const moodboardAssetsById = new Map(
    (moodboardAssets ?? []).map((asset) => [asset.id, asset]),
  );
  const invalidMoodboardReference = moodboardAssetIds.some((assetId) => {
    const asset = moodboardAssetsById.get(assetId);
    return (
      !asset ||
      asset.mime_type !== "image/png" ||
      !acceptableRights.has(asset.rights_status) ||
      !hasProvenance(asset.provenance) ||
      !String(asset.storage_path).startsWith(`campaigns/${campaignId}/moodboards/`)
    );
  });
  if (invalidMoodboardReference) {
    return block(
      "PRESENTATION_VISUAL_MOODBOARD_UNAVAILABLE",
      "The approved Moodboard image reference could not be verified.",
    );
  }
  const moodboardReferences = (moodboardItems ?? []).flatMap((item) =>
    item.asset_id && moodboardAssetsById.has(item.asset_id)
      ? [{
          itemId: item.id,
          assetId: item.asset_id,
          caption: String(item.caption ?? ""),
          visualRationale: String(item.visual_rationale ?? ""),
        }]
      : [],
  );

  const dependencySnapshot = {
    contractVersion: "campaign-presentation-visual-v1",
    campaignBrain: { buildId: applicable.brain_build_id, vectorStoreId: applicable.vector_store_id },
    foundation: { id: foundation.id, version: foundation.version_number, hash: foundation.snapshot_hash, sections: creativeFoundationSectionDefinitions.map(({ key }) => ({ key, contentHash: foundationHashes.get(key) })) },
    visualDirection: { id: art.id, version: art.version, contentHash: art.content_hash },
    selectedKeyVisuals: selectedKeyVisuals.map((item) => ({ id: item.id, version: item.version, selectionVersion: item.selectionVersion, manifestHash: item.manifestHash, assetId: item.assetId })),
    moodboard: { id: moodboard.id, version: moodboard.version, manifestHash: moodboard.manifest_hash },
  };
  return {
    state: "READY",
    scope: {
      campaignId,
      brandId: campaign.brand_id,
      artDirection: { id: art.id, version: art.version, contentHash: art.content_hash, content: art.content as JsonObject },
      selectedKeyVisuals,
      moodboard: {
        id: moodboard.id,
        version: moodboard.version,
        manifestHash: moodboard.manifest_hash,
        references: moodboardReferences,
      },
      dependencySnapshotHash: hashSnapshot(dependencySnapshot),
    },
  };
}
