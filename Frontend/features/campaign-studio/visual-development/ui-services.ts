import "server-only";

import { createAgentImageSignedUrls } from "@/features/agents/runs/image-storage";
import { getCampaignPilotById } from "@/features/admin/campaign-studio/services";
import { getCurrentApplicableCampaignBrainBuild } from "@/features/campaign-studio/creative-ideation/services";
import { isExactCreativeFoundationSectionSet } from "@/features/campaign-studio/creative-ideation/types";
import { isMappedVisualStaleReason } from "@/features/campaign-studio/stale-reason-display";
import type {
  ArtDirectionView,
  KeyVisualCandidateView,
  MoodboardView,
  ReflectionState,
  VisualDevelopmentWorkspaceData,
  VisualReflection,
} from "@/features/campaign-studio/visual-development/ui-types";
import { createAdminClient } from "@/lib/supabase/admin";
import { sanitizeAgentOutputValue } from "@/lib/ai/agent-output";

function reflectionState(value: unknown): ReflectionState {
  return value === "ALIGNED" || value === "NEEDS_ATTENTION" || value === "INSUFFICIENT_EVIDENCE"
    ? value
    : "NOT_EVALUATED";
}

function findings(value: unknown): VisualReflection["findings"] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    const status = reflectionState(row.status);
    if (status === "NOT_EVALUATED") return [];
    return [{
      criterion: String(row.criterion ?? row.criterion_id ?? "Creative alignment"),
      status,
      evidence: typeof row.evidence === "string" ? row.evidence : typeof row.evidence_source === "string" ? row.evidence_source : null,
      impact: typeof row.impact === "string" ? row.impact : "",
      explanation: typeof row.explanation === "string" ? row.explanation : "",
    }];
  });
}

export async function getVisualDevelopmentWorkspace(campaignId: string): Promise<VisualDevelopmentWorkspaceData | null> {
  const campaign = await getCampaignPilotById(campaignId);
  if (!campaign) return null;
  const admin = createAdminClient();
  const applicable = await getCurrentApplicableCampaignBrainBuild(campaignId);
  const [snapshotResult, artResult, candidateResult, boardResult] = await Promise.all([
    admin.from("campaign_creative_foundation_snapshots").select("id,version_number,status,brain_build_id,stale_reason,stale_at,created_at").eq("campaign_pilot_id", campaignId).order("version_number", { ascending: false }),
    admin.from("campaign_art_directions").select("id,version,content,status,stale_reason,stale_at,created_at,foundation_snapshot_id").eq("campaign_pilot_id", campaignId).order("version", { ascending: false }),
    admin.from("campaign_key_visual_concepts").select("id,version,title,visual_brief,vision_manifest,origin,route,rights_status,evaluation_state,selected_for_moodboard,selection_version,status,stale_reason,stale_at,asset_id,created_at").eq("campaign_pilot_id", campaignId).order("created_at", { ascending: false }),
    admin.from("campaign_key_visual_moodboards").select("id,version,visual_rationale,status,evaluation_state,rights_status,selected_key_visual_concept_ids,stale_reason,stale_at,created_at").eq("campaign_pilot_id", campaignId).order("version", { ascending: false }),
  ]);
  for (const result of [snapshotResult, artResult, candidateResult, boardResult]) if (result.error) throw result.error;

  const snapshots = snapshotResult.data ?? [];
  const currentSnapshotFlagResult = snapshots.length
    ? await admin
        .from("campaign_creative_foundation_snapshots")
        .select("id")
        .eq("campaign_pilot_id", campaignId)
        .eq("is_current", true)
    : { data: [], error: null };
  const hasVersionedSnapshotSchema = !currentSnapshotFlagResult.error;
  const currentSnapshotIds = new Set((currentSnapshotFlagResult.data ?? []).map((row) => row.id));
  const snapshotIds = snapshots.map((snapshot) => snapshot.id);
  const snapshotItemsResult = snapshotIds.length
    ? await admin.from("campaign_creative_foundation_snapshot_items").select("foundation_snapshot_id,section_key").in("foundation_snapshot_id", snapshotIds)
    : { data: [], error: null };
  if (snapshotItemsResult.error) throw snapshotItemsResult.error;
  const snapshotSectionKeys = new Map<string, string[]>();
  for (const item of snapshotItemsResult.data ?? []) {
    snapshotSectionKeys.set(item.foundation_snapshot_id, [
      ...(snapshotSectionKeys.get(item.foundation_snapshot_id) ?? []),
      item.section_key,
    ]);
  }
  const readySnapshot = snapshots.find(
    (snapshot) =>
      snapshot.status === "READY" &&
      (!hasVersionedSnapshotSchema || currentSnapshotIds.has(snapshot.id)) &&
      snapshot.brain_build_id === applicable?.brain_build_id &&
      isExactCreativeFoundationSectionSet(snapshotSectionKeys.get(snapshot.id) ?? []),
  ) ?? null;
  const artRows = artResult.data ?? [];
  const candidateRows = candidateResult.data ?? [];
  const boardRows = boardResult.data ?? [];
  const unhandledStaleReasons = new Set(
    [
      ...snapshots.filter((row) => row.status === "STALE"),
      ...artRows.filter((row) => row.status === "STALE"),
      ...candidateRows.filter((row) => row.status === "STALE"),
      ...boardRows.filter((row) => row.status === "STALE"),
    ].flatMap((row) =>
      isMappedVisualStaleReason(row.stale_reason) ? [] : [row.stale_reason],
    ),
  );
  for (const staleReason of unhandledStaleReasons) {
    console.warn(
      "[visual-development] Unhandled stale_reason; using generic copy.",
      { campaignId, staleReason },
    );
  }
  const artIds = artRows.map((row) => row.id);
  const candidateIds = candidateRows.map((row) => row.id);
  const boardIds = boardRows.map((row) => row.id);
  const [artEvaluations, candidateEvaluations, assetResult, boardItemsResult, boardEvaluations] = await Promise.all([
    artIds.length ? admin.from("campaign_art_direction_evaluations").select("id,campaign_art_direction_id,status,findings,created_at").in("campaign_art_direction_id", artIds).order("created_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
    candidateIds.length ? admin.from("campaign_key_visual_evaluations").select("id,campaign_key_visual_concept_id,status,findings,created_at").in("campaign_key_visual_concept_id", candidateIds).order("created_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
    admin.from("campaign_visual_assets").select("id,storage_path,width,height").eq("campaign_pilot_id", campaignId),
    boardIds.length ? admin.from("campaign_key_visual_moodboard_items").select("id,moodboard_id,position,source_kind,source_key_visual_concept_id,asset_id,caption,visual_rationale").eq("campaign_pilot_id", campaignId).in("moodboard_id", boardIds).order("position") : Promise.resolve({ data: [], error: null }),
    boardIds.length ? admin.from("campaign_key_visual_moodboard_evaluations").select("id,moodboard_id,moodboard_run_id,scope,moodboard_item_id,criterion,status,evidence,impact,explanation,created_at").in("moodboard_id", boardIds).order("created_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
  ]);
  for (const result of [artEvaluations, candidateEvaluations, assetResult, boardItemsResult, boardEvaluations]) if (result.error) throw result.error;

  const assetRows = assetResult.data ?? [];
  const signedUrls = await createAgentImageSignedUrls(assetRows.map((asset) => asset.storage_path));
  const assets = new Map(assetRows.map((asset, index) => [asset.id, { id: asset.id, width: asset.width, height: asset.height, signedUrl: signedUrls[index] ?? null }]));

  const artReflection = new Map<string, VisualReflection>();
  for (const row of artEvaluations.data ?? []) if (!artReflection.has(row.campaign_art_direction_id)) artReflection.set(row.campaign_art_direction_id, { id: row.id, status: reflectionState(row.status), findings: findings(row.findings), createdAt: row.created_at });
  const candidateReflection = new Map<string, VisualReflection>();
  for (const row of candidateEvaluations.data ?? []) if (!candidateReflection.has(row.campaign_key_visual_concept_id)) candidateReflection.set(row.campaign_key_visual_concept_id, { id: row.id, status: reflectionState(row.status), findings: findings(row.findings), createdAt: row.created_at });

  const boardFindingRows = boardEvaluations.data ?? [];
  const boardReflections = new Map<string, VisualReflection>();
  for (const boardId of boardIds) {
    const rows = boardFindingRows.filter((row) => row.moodboard_id === boardId);
    if (!rows.length) continue;
    const latestRunId = rows[0].moodboard_run_id;
    const latest = rows.filter((row) => row.moodboard_run_id === latestRunId);
    const status: ReflectionState = latest.some((row) => row.status === "INSUFFICIENT_EVIDENCE") ? "INSUFFICIENT_EVIDENCE" : latest.some((row) => row.status === "NEEDS_ATTENTION") ? "NEEDS_ATTENTION" : "ALIGNED";
    boardReflections.set(boardId, { id: rows[0].id, status, findings: latest.map((row) => ({ criterion: row.criterion, status: row.status, evidence: row.evidence, impact: row.impact, explanation: row.explanation, scope: row.scope, itemId: row.moodboard_item_id })), createdAt: rows[0].created_at });
  }

  const artDirections: ArtDirectionView[] = artRows.map((row) => ({ id: row.id, version: row.version, content: row.content as ArtDirectionView["content"], status: row.status, staleReason: row.stale_reason, staleAt: row.stale_at, createdAt: row.created_at, reflection: artReflection.get(row.id) ?? null }));
  const candidates: KeyVisualCandidateView[] = candidateRows.map((row) => ({ id: row.id, version: row.version, title: row.title, visualBrief: row.visual_brief as KeyVisualCandidateView["visualBrief"], visionManifest: row.vision_manifest as KeyVisualCandidateView["visionManifest"], origin: row.origin, route: row.route, rightsStatus: row.rights_status, evaluationState: reflectionState(row.evaluation_state), selectedForMoodboard: row.selected_for_moodboard, selectionVersion: row.selection_version, status: row.status, staleReason: row.stale_reason, staleAt: row.stale_at, asset: assets.get(row.asset_id) ?? { id: row.asset_id, width: null, height: null, signedUrl: null }, reflection: candidateReflection.get(row.id) ?? null, createdAt: row.created_at }));
  const itemRows = boardItemsResult.data ?? [];
  const moodboards: MoodboardView[] = boardRows.map((board) => ({
    id: board.id, version: board.version, visualRationale: board.visual_rationale, status: board.status,
    evaluationState: reflectionState(board.evaluation_state), rightsStatus: board.rights_status,
    selectedConceptIds: board.selected_key_visual_concept_ids, staleReason: board.stale_reason, staleAt: board.stale_at, createdAt: board.created_at,
    reflection: boardReflections.get(board.id) ?? null,
    items: itemRows.filter((item) => item.moodboard_id === board.id).map((item) => ({ id: item.id, position: item.position, sourceKind: item.source_kind, sourceCandidateId: item.source_key_visual_concept_id, caption: item.caption, visualRationale: item.visual_rationale, asset: item.asset_id ? (assets.get(item.asset_id) ?? { id: item.asset_id, width: null, height: null, signedUrl: null }) : { id: null, width: null, height: null, signedUrl: null }, reflections: (boardReflections.get(board.id)?.findings ?? []).filter((finding) => finding.scope === "ITEM" && finding.itemId === item.id) })),
  }));

  const latestArtRow = artRows.find(
    (art) => art.status !== "STALE" && art.foundation_snapshot_id === readySnapshot?.id,
  ) ?? null;
  const latestArt = latestArtRow
    ? artDirections.find((art) => art.id === latestArtRow.id) ?? null
    : null;
  const readyArt = artDirections.find((art) => art.status === "READY_FOR_KEY_VISUALS") ?? null;
  const activeCandidates = candidates.filter((candidate) => candidate.status === "ACTIVE");
  const selectedCandidates = activeCandidates.filter((candidate) => candidate.selectedForMoodboard);
  const currentBoard = moodboards.find((board) => board.status !== "STALE") ?? moodboards[0] ?? null;
  const displayedSnapshot = readySnapshot ?? snapshots[0] ?? null;
  const artState = latestArt?.status === "READY_FOR_KEY_VISUALS" ? "READY" : latestArt?.status === "DRAFT" ? "IN_PROGRESS" : latestArt?.status === "STALE" ? "STALE" : readySnapshot ? "AVAILABLE" : snapshots.length ? "STALE" : "LOCKED";
  const keyState = !readyArt ? (artDirections.some((art) => art.status === "STALE") ? "STALE" : "LOCKED") : selectedCandidates.length ? "READY" : activeCandidates.length ? "IN_PROGRESS" : "AVAILABLE";
  const moodboardState = !readyArt || !selectedCandidates.length ? (moodboards.some((board) => board.status === "STALE") ? "STALE" : "LOCKED") : currentBoard?.status === "READY_FOR_PROPOSAL" ? "READY" : currentBoard?.status === "DRAFT" && currentBoard.evaluationState !== "NOT_EVALUATED" ? "AWAITING_APPROVAL" : currentBoard?.status === "DRAFT" ? "IN_PROGRESS" : currentBoard?.status === "STALE" ? "STALE" : "AVAILABLE";

  return sanitizeAgentOutputValue({
    campaignId, campaignName: campaign.campaign.name, brandName: campaign.brand.name,
    brain: { buildId: applicable?.brain_build_id ?? null, buildNumber: applicable?.build_number ?? null, applicable: Boolean(applicable) },
    foundation: displayedSnapshot ? { id: displayedSnapshot.id, version: displayedSnapshot.version_number, status: readySnapshot ? "READY" : "STALE", staleReason: displayedSnapshot.stale_reason, staleAt: displayedSnapshot.stale_at } : null,
    stages: { ART_DIRECTION: artState, KEY_VISUALS: keyState, MOODBOARD: moodboardState },
    artDirections, readyArtDirectionId: readyArt?.id ?? null, candidates, moodboards,
  });
}
