import "server-only";

import { listCreativeAssetTypes } from "@/features/campaign-studio/proposal-builder/creative-asset-catalog";
import { DomainError } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/utils";

export type MediaPlanExecutionTrack = {
  key: string;
  label: string;
  selected: boolean;
  locked: boolean;
};

/** The current Media Plan is the execution brief for this campaign. */
export async function getMediaPlanExecutionTracks(input: {
  campaignId: string;
  documentVersionId: string;
  reviewStatus: string;
}): Promise<MediaPlanExecutionTrack[]> {
  const catalog = await listCreativeAssetTypes();
  if (!catalog.length) return [];

  if (
    !isUuid(input.campaignId) ||
    !isUuid(input.documentVersionId) ||
    input.reviewStatus !== "APPROVED"
  ) {
    return catalog.map((type) => ({
      key: type.key,
      label: type.label,
      selected: true,
      locked: false,
    }));
  }

  const result = await createAdminClient()
    .from("campaign_media_plan_execution_tracks")
    .select("asset_type_key,is_selected,locked_at")
    .eq("campaign_pilot_id", input.campaignId)
    .eq("document_version_id", input.documentVersionId);
  if (result.error) throw result.error;
  const rows = new Map(
    (result.data ?? []).map((row) => [row.asset_type_key, row]),
  );
  return catalog.map((type) => {
    const row = rows.get(type.key);
    return {
      key: type.key,
      label: type.label,
      selected: row ? row.is_selected : true,
      locked: Boolean(row?.locked_at),
    };
  });
}

export async function getApprovedExecutionTrackKeys(campaignId: string) {
  if (!isUuid(campaignId)) {
    throw new DomainError(
      "MEDIA_PLAN_EXECUTION_TRACKS_INVALID",
      "Campaign execution departments could not be verified.",
    );
  }
  const admin = createAdminClient();
  const documentResult = await admin
    .from("campaign_pilot_documents")
    .select("id")
    .eq("campaign_pilot_id", campaignId)
    .eq("document_type", "MEDIA_PLAN")
    .maybeSingle();
  if (documentResult.error) throw documentResult.error;
  if (!documentResult.data) {
    throw new DomainError(
      "MEDIA_PLAN_EXECUTION_TRACKS_UNAVAILABLE",
      "Approve the Media Plan before creating execution work.",
    );
  }
  const versionResult = await admin
    .from("campaign_pilot_document_versions")
    .select("id,review_status")
    .eq("document_id", documentResult.data.id)
    .eq("is_current", true)
    .maybeSingle();
  if (versionResult.error) throw versionResult.error;
  if (!versionResult.data || versionResult.data.review_status !== "APPROVED") {
    throw new DomainError(
      "MEDIA_PLAN_EXECUTION_TRACKS_UNAVAILABLE",
      "Approve the Media Plan before creating execution work.",
    );
  }
  const selectionResult = await admin
    .from("campaign_media_plan_execution_tracks")
    .select("asset_type_key,is_selected,locked_at")
    .eq("campaign_pilot_id", campaignId)
    .eq("document_version_id", versionResult.data.id);
  if (selectionResult.error) throw selectionResult.error;
  const rows = selectionResult.data ?? [];
  if (!rows.length || rows.some((row) => !row.locked_at)) {
    throw new DomainError(
      "MEDIA_PLAN_EXECUTION_TRACKS_UNAVAILABLE",
      "Media Plan execution departments have not been locked yet.",
    );
  }
  const selectedKeys = rows
    .filter((row) => row.is_selected)
    .map((row) => row.asset_type_key);
  if (!selectedKeys.length) {
    throw new DomainError(
      "MEDIA_PLAN_EXECUTION_TRACKS_UNAVAILABLE",
      "The approved Media Plan has no execution departments.",
    );
  }
  return selectedKeys;
}

export async function assertExecutionTrackEnabled(
  campaignId: string,
  assetTypeKey: string,
) {
  const selectedKeys = await getApprovedExecutionTrackKeys(campaignId);
  if (!selectedKeys.includes(assetTypeKey)) {
    throw new DomainError(
      "MEDIA_PLAN_EXECUTION_TRACK_DISABLED",
      "This execution department is not selected in the approved Media Plan.",
    );
  }
  return selectedKeys;
}
