import "server-only";

import { syncApprovedCampaignKnowledge } from "@/features/campaign-studio/approved-knowledge-sync";
import { createAdminClient } from "@/lib/supabase/admin";

export const visualDevelopmentKnowledgeArtifactKeys = [
  "visual-development",
  "key-visual-image-knowledge",
  "moodboard-image-knowledge",
] as const;

type ApprovedVisualKnowledgeRow = {
  id: string;
  artifact_key: string;
  openai_file_id: string | null;
  vector_store_file_id: string | null;
};

export function hasCompleteVisualDevelopmentKnowledge(
  rows: Array<{ artifact_key: string; openai_file_id?: string | null; vector_store_file_id?: string | null }>,
) {
  const ready = new Set(
    rows.flatMap((row) =>
      row.openai_file_id && row.vector_store_file_id ? [row.artifact_key] : [],
    ),
  );
  return visualDevelopmentKnowledgeArtifactKeys.every((key) => ready.has(key));
}

export async function loadReadyVisualDevelopmentKnowledge(input: {
  campaignId: string;
  brainBuildId: string;
}) {
  const { data, error } = await createAdminClient()
    .from("campaign_approved_knowledge_artifacts")
    .select("id,artifact_key,openai_file_id,vector_store_file_id")
    .eq("campaign_pilot_id", input.campaignId)
    .eq("brain_build_id", input.brainBuildId)
    .eq("stage_key", "VISUAL_DEVELOPMENT")
    .eq("ingestion_status", "READY")
    .in("artifact_key", [...visualDevelopmentKnowledgeArtifactKeys]);
  if (error) throw error;
  const rows = (data ?? []) as ApprovedVisualKnowledgeRow[];
  if (!hasCompleteVisualDevelopmentKnowledge(rows)) return null;
  return {
    rows,
    anchor: rows.find((row) => row.artifact_key === "visual-development")!,
  };
}

export async function syncApprovedVisualDevelopmentKnowledge(input: {
  campaignId: string;
  moodboardId: string;
  approvedBy: string;
}) {
  const admin = createAdminClient();
  const { data: board, error: boardError } = await admin
    .from("campaign_key_visual_moodboards")
    .select("id,version,status,art_direction_id,visual_rationale,board_manifest,manifest_hash,selected_key_visual_concept_ids")
    .eq("id", input.moodboardId)
    .eq("campaign_pilot_id", input.campaignId)
    .single();
  if (boardError) throw boardError;
  if (board.status !== "READY_FOR_PROPOSAL") {
    throw new Error("Only a human-approved Moodboard can become Campaign Knowledge.");
  }

  const conceptIds = Array.isArray(board.selected_key_visual_concept_ids)
    ? board.selected_key_visual_concept_ids.filter((id): id is string => typeof id === "string")
    : [];
  const [visualLanguageResult, conceptResult, itemResult] = await Promise.all([
    admin
      .from("campaign_art_directions")
      .select("id,version,content,content_hash")
      .eq("id", board.art_direction_id)
      .eq("campaign_pilot_id", input.campaignId)
      .single(),
    conceptIds.length
      ? admin
          .from("campaign_key_visual_concepts")
          .select("id,version,selection_version,title,visual_brief,vision_manifest,manifest_hash,asset_id,rights_status,provenance")
          .eq("campaign_pilot_id", input.campaignId)
          .in("id", conceptIds)
      : Promise.resolve({ data: [], error: null }),
    admin
      .from("campaign_key_visual_moodboard_items")
      .select("id,position,source_kind,source_key_visual_concept_id,asset_id,caption,visual_rationale,item_manifest")
      .eq("campaign_pilot_id", input.campaignId)
      .eq("moodboard_id", input.moodboardId)
      .order("position"),
  ]);
  if (visualLanguageResult.error) throw visualLanguageResult.error;
  if (conceptResult.error) throw conceptResult.error;
  if (itemResult.error) throw itemResult.error;

  const concepts = conceptResult.data ?? [];
  const items = itemResult.data ?? [];
  const assetIds = [...new Set([
    ...concepts.map((row) => row.asset_id),
    ...items.map((row) => row.asset_id),
  ].filter((id): id is string => typeof id === "string"))];
  const assetResult = assetIds.length
    ? await admin
        .from("campaign_visual_assets")
        .select("id,storage_path,sha256,mime_type,byte_size,width,height,rights_status,provenance")
        .eq("campaign_pilot_id", input.campaignId)
        .in("id", assetIds)
    : { data: [], error: null };
  if (assetResult.error) throw assetResult.error;
  const assets = new Map((assetResult.data ?? []).map((asset) => [asset.id, asset]));

  const keyVisualKnowledge = concepts.map((concept) => ({
    ...concept,
    image: assets.get(concept.asset_id) ?? null,
  }));
  const moodboardKnowledge = items.map((item) => ({
    ...item,
    image: item.asset_id ? assets.get(item.asset_id) ?? null : null,
  }));
  const version = String(board.version);

  return Promise.all([
    syncApprovedCampaignKnowledge({
      campaignId: input.campaignId,
      stage: "VISUAL_DEVELOPMENT",
      artifactKey: "visual-development",
      artifactVersion: version,
      approvedBy: input.approvedBy,
      content: `# Approved Visual Language\n\nVersion: ${visualLanguageResult.data.version}\nContent hash: ${visualLanguageResult.data.content_hash}\n\n${JSON.stringify(visualLanguageResult.data.content, null, 2)}`,
    }),
    syncApprovedCampaignKnowledge({
      campaignId: input.campaignId,
      stage: "VISUAL_DEVELOPMENT",
      artifactKey: "key-visual-image-knowledge",
      artifactVersion: version,
      approvedBy: input.approvedBy,
      content: `# Approved Key Visual Image Knowledge\n\nThese records describe the exact human-selected image outputs. The original PNG assets remain authoritative and are referenced by asset ID, storage path, hash, dimensions, rights and provenance.\n\n${JSON.stringify(keyVisualKnowledge, null, 2)}`,
    }),
    syncApprovedCampaignKnowledge({
      campaignId: input.campaignId,
      stage: "VISUAL_DEVELOPMENT",
      artifactKey: "moodboard-image-knowledge",
      artifactVersion: version,
      approvedBy: input.approvedBy,
      content: `# Approved Moodboard Image Knowledge\n\nMoodboard manifest hash: ${board.manifest_hash}\nRationale: ${board.visual_rationale}\n\nBoard manifest:\n${JSON.stringify(board.board_manifest, null, 2)}\n\nImage items:\n${JSON.stringify(moodboardKnowledge, null, 2)}`,
    }),
  ]);
}
