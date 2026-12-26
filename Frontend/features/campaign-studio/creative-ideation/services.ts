import "server-only";

import { getCampaignPilotById } from "@/features/admin/campaign-studio/services";
import {
  directionFromSchemaRow,
  legacyDirectionColumns,
  preferredDirectionReadColumns,
  recordDirectionReadSchemaResult,
  type DirectionSchemaRow,
} from "@/features/campaign-studio/creative-ideation/direction-schema-compat";
import {
  creativeIdeationGate,
  isCreativeIdeationTestBypassEnabled,
} from "@/features/campaign-studio/creative-ideation/gate";
import { deriveCreativeStrategyPendingChange } from "@/features/campaign-studio/creative-ideation/strategy-versioning";
import { classifyStrategyStaleReason } from "@/features/campaign-studio/stale-reason-display";
import {
  creativeFoundationSectionDefinitions,
  isExactCreativeFoundationSectionSet,
  isCreativeFoundationSectionKey,
  type CreativeAsset,
  type CreativeBriefSection,
  type CreativeEvaluation,
  type CreativeFoundationReview,
  type CreativeIdeationWorkspace,
  type CreativeMessage,
  type CreativeSource,
} from "@/features/campaign-studio/creative-ideation/types";
import { DomainError, wrapSupabaseError } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/utils";

type KnowledgeSetRow = {
  id: string;
  campaign_pilot_id: string;
  brand_id: string;
  vector_store_id: string | null;
};

type BriefRow = {
  id: string;
  campaign_pilot_id: string;
  knowledge_set_id: string;
  status: "DRAFT" | "APPROVED";
  language_code: string;
  approved_at: string | null;
};

type ApplicableBrainBuild = {
  brain_build_id: string;
  build_number: number;
  vector_store_id: string;
};

type EditableCreativeBriefCampaignRow = {
  id: string;
  brand_id: string;
  campaign_creative_briefs:
    | Array<Pick<BriefRow, "id" | "status">>
    | Pick<BriefRow, "id" | "status">
    | null;
};

export type EditableCreativeBriefGate = {
  brief: Pick<BriefRow, "id" | "status">;
  knowledgeSet: {
    brainBuildId: string | null;
    brainBuildNumber: number | null;
    vectorStoreId: string | null;
  };
};

type FoundationReadinessRow = {
  section_key: string;
  direction_id: string;
  brain_build_id: string;
  rule_version: string;
  rule_content_hash: string;
  direction_content_hash: string;
  readiness_state: string;
  stale_at: string | null;
  stale_reason: string | null;
};

type FoundationSnapshotRow = {
  id: string;
  version_number: number;
  status: string;
  brain_build_id: string;
  rule_version: string;
  rule_content_hash: string;
  snapshot_hash: string;
};

function stringArray(value: unknown) {
  return Array.isArray(value)
    ? value.flatMap((item) => (typeof item === "string" ? [item] : []))
    : [];
}

function isCandidateSchemaUnavailable(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const code = String((error as { code?: unknown }).code ?? "");
  const message = String((error as { message?: unknown }).message ?? "");
  return (
    code === "42P01" ||
    code === "42703" ||
    message.includes("campaign_creative_foundation_candidates")
  );
}

async function loadFoundationReview(
  admin: ReturnType<typeof createAdminClient>,
  creativeBriefId: string,
): Promise<CreativeFoundationReview> {
  const empty: CreativeFoundationReview = {
    candidate: null,
    evaluation: null,
    publication: null,
  };
  try {
    const candidateResult = await admin
      .from("campaign_creative_foundation_candidates")
      .select("id,candidate_hash,status,created_at,stale_reason")
      .eq("creative_brief_id", creativeBriefId)
      .in("status", ["PENDING_EVALUATION", "EVALUATED", "PUBLICATION_PENDING"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (candidateResult.error) {
      if (isCandidateSchemaUnavailable(candidateResult.error)) return empty;
      throw candidateResult.error;
    }
    if (!candidateResult.data) return empty;
    const candidate = candidateResult.data as {
      id: string;
      candidate_hash: string;
      status: NonNullable<CreativeFoundationReview["candidate"]>["status"];
      created_at: string;
      stale_reason: string | null;
    };
    const [evaluationResult, publicationResult] = await Promise.all([
      admin
        .from("campaign_creative_foundation_evaluation_summaries")
        .select("id,verdict,overall_score,structured_result,evaluated_at")
        .eq("candidate_id", candidate.id)
        .maybeSingle(),
      admin
        .from("campaign_creative_foundation_publications")
        .select("id,status,failure_code,failure_details")
        .eq("candidate_id", candidate.id)
        .maybeSingle(),
    ]);
    if (evaluationResult.error) throw evaluationResult.error;
    if (publicationResult.error) throw publicationResult.error;
    const evaluationRow = evaluationResult.data as {
      id: string;
      verdict: NonNullable<CreativeFoundationReview["evaluation"]>["verdict"];
      overall_score: number | string | null;
      structured_result: Record<string, unknown>;
      evaluated_at: string;
    } | null;
    const publicationRow = publicationResult.data as {
      id: string;
      status: NonNullable<CreativeFoundationReview["publication"]>["status"];
      failure_code: string | null;
      failure_details: string | null;
    } | null;
    return {
      candidate: {
        id: candidate.id,
        hash: candidate.candidate_hash,
        status: candidate.status,
        createdAt: candidate.created_at,
        staleReason: candidate.stale_reason,
      },
      evaluation: evaluationRow
        ? {
            id: evaluationRow.id,
            verdict: evaluationRow.verdict,
            overallScore:
              evaluationRow.overall_score === null
                ? null
                : Number(evaluationRow.overall_score),
            crossSectionFindings: stringArray(
              evaluationRow.structured_result.cross_section_findings,
            ),
            criticalFailures: stringArray(
              evaluationRow.structured_result.critical_failures,
            ),
            recommendedHumanDecision:
              typeof evaluationRow.structured_result
                .recommended_human_decision === "string"
                ? evaluationRow.structured_result.recommended_human_decision
                : "",
            evaluatedAt: evaluationRow.evaluated_at,
          }
        : null,
      publication: publicationRow
        ? {
            id: publicationRow.id,
            status: publicationRow.status,
            failureCode: publicationRow.failure_code,
            failureDetails: publicationRow.failure_details,
          }
        : null,
    };
  } catch (error) {
    if (isCandidateSchemaUnavailable(error)) return empty;
    throw wrapSupabaseError(error, "Could not load Final Coherence Review");
  }
}

function sources(value: unknown): CreativeSource[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    if (typeof row.fileId !== "string" || typeof row.filename !== "string") {
      return [];
    }
    return [{
      fileId: row.fileId,
      filename: row.filename,
      score: typeof row.score === "number" ? row.score : null,
    }];
  });
}

export async function getCurrentApplicableCampaignBrainBuild(
  campaignId: string,
): Promise<ApplicableBrainBuild | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .rpc("get_current_applicable_campaign_brain_build", {
      p_campaign_pilot_id: campaignId,
    })
    .maybeSingle();
  if (error) throw wrapSupabaseError(error, "Could not load Campaign Knowledge");
  return (data as ApplicableBrainBuild | null) ?? null;
}

function campaignBrief(
  campaign: EditableCreativeBriefCampaignRow,
): Pick<BriefRow, "id" | "status"> | null {
  const relation = campaign.campaign_creative_briefs;
  if (Array.isArray(relation)) return relation[0] ?? null;
  return relation ?? null;
}

async function ensureKnowledgeSet(
  campaignId: string,
  brandId: string,
  vectorStoreId: string | null,
) {
  const admin = createAdminClient();
  const { data: existingData, error: existingError } = await admin
    .from("campaign_knowledge_sets")
    .select("id, campaign_pilot_id, brand_id, vector_store_id")
    .eq("campaign_pilot_id", campaignId)
    .maybeSingle();
  if (existingError) {
    throw wrapSupabaseError(existingError, "Could not inspect Campaign Knowledge");
  }
  const existing = (existingData as KnowledgeSetRow | null) ?? null;
  const { data, error } = await admin
    .from("campaign_knowledge_sets")
    .upsert(
      {
        campaign_pilot_id: campaignId,
        brand_id: brandId,
        vector_store_id: vectorStoreId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "campaign_pilot_id" },
    )
    .select("id, campaign_pilot_id, brand_id, vector_store_id")
    .single();
  if (error) throw wrapSupabaseError(error, "Could not prepare Campaign Knowledge");
  return {
    knowledgeSet: data as KnowledgeSetRow,
    vectorStoreChanged:
      existing !== null && existing.vector_store_id !== vectorStoreId,
  };
}

async function ensureBrief(campaignId: string, knowledgeSetId: string) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("campaign_creative_briefs")
    .upsert(
      { campaign_pilot_id: campaignId, knowledge_set_id: knowledgeSetId },
      { onConflict: "campaign_pilot_id" },
    )
    .select(
      "id, campaign_pilot_id, knowledge_set_id, status, language_code, approved_at",
    )
    .single();
  if (error) throw wrapSupabaseError(error, "Could not prepare Creative Brief");

  const brief = data as BriefRow;
  const { error: sectionError } = await admin
    .from("campaign_creative_brief_sections")
    .upsert(
      // Historical rows remain in the database for audit, but only the active
      // six-section Creative Foundation contract is initialized for workflows.
      creativeFoundationSectionDefinitions.map((section, index) => ({
        creative_brief_id: brief.id,
        section_key: section.key,
        sort_order: index + 1,
      })),
      { onConflict: "creative_brief_id,section_key", ignoreDuplicates: true },
    );
  if (sectionError) {
    throw wrapSupabaseError(sectionError, "Could not prepare Creative Brief sections");
  }
  return brief;
}

async function syncUpstreamKnowledgeSources(
  knowledgeSetId: string,
  workspace: NonNullable<Awaited<ReturnType<typeof getCampaignPilotById>>>,
  hasApplicableBrainBuild: boolean,
) {
  const rows = workspace.documents.flatMap((document) =>
    document.currentVersion
      ? [{
          knowledge_set_id: knowledgeSetId,
          source_type: document.type,
          document_version_id: document.currentVersion.id,
          creative_brief_id: null,
          ingestion_status:
            hasApplicableBrainBuild ? "READY" : "PENDING",
          updated_at: new Date().toISOString(),
        }]
      : [],
  );
  if (rows.length === 0) return;
  const { error } = await createAdminClient()
    .from("campaign_knowledge_sources")
    .upsert(rows, { onConflict: "knowledge_set_id,source_type" });
  if (error) throw wrapSupabaseError(error, "Could not map Campaign Knowledge sources");
}

export async function getCreativeIdeationWorkspace(
  campaignId: string,
): Promise<CreativeIdeationWorkspace | null> {
  if (!isUuid(campaignId)) return null;
  const campaignWorkspace = await getCampaignPilotById(campaignId);
  if (!campaignWorkspace) return null;

  const applicableBrainBuild =
    await getCurrentApplicableCampaignBrainBuild(campaignId);
  const preparedKnowledgeSet = await ensureKnowledgeSet(
    campaignId,
    campaignWorkspace.brand.id,
    applicableBrainBuild?.vector_store_id ?? null,
  );
  if (preparedKnowledgeSet.vectorStoreChanged) {
    await archiveCreativeOutputsForKnowledgeRepair({
      campaignId,
      archivedBy: null,
      reason: "Campaign Brain dependency changed.",
    });
  }
  const knowledgeSet = preparedKnowledgeSet.knowledgeSet;
  const brief = await ensureBrief(campaignId, knowledgeSet.id);
  await syncUpstreamKnowledgeSources(
    knowledgeSet.id,
    campaignWorkspace,
    Boolean(applicableBrainBuild),
  );

  const admin = createAdminClient();
  const [sectionResult, directionResult, threadResult, evaluationResult, assetResult, sourceResult, readinessResult, snapshotResult, artDirectionResult] =
    await Promise.all([
      admin
        .from("campaign_creative_brief_sections")
        .select("id, section_key, content, marked_done, sort_order")
        .eq("creative_brief_id", brief.id)
        .order("sort_order"),
      (async () => {
        let result = await admin
          .from("campaign_creative_directions")
          .select(preferredDirectionReadColumns())
          .eq("creative_brief_id", brief.id)
          .order("updated_at", { ascending: false });
        if (recordDirectionReadSchemaResult(result.error)) {
          result = await admin
            .from("campaign_creative_directions")
            .select(legacyDirectionColumns)
            .eq("creative_brief_id", brief.id)
            .order("updated_at", { ascending: false });
        }
        return result;
      })(),
      admin
        .from("campaign_creative_threads")
        .select("id, section_key")
        .eq("creative_brief_id", brief.id)
        .eq("agent_kind", "BRAINSTORMER"),
      admin
        .from("campaign_creative_evaluations")
        .select("id, agent_run_id, creative_direction_id, section_key, status, explanation, violated_criteria, evidence_source, confidence, sources, resolved_at, created_at")
        .eq("creative_brief_id", brief.id)
        .is("archived_at", null)
        .order("created_at", { ascending: false }),
      admin
        .from("campaign_creative_assets")
        .select("id, storage_path, original_name, mime_type, caption, alt_text, sort_order")
        .eq("creative_brief_id", brief.id)
        .order("sort_order"),
      admin
        .from("campaign_knowledge_sources")
        .select("ingestion_status")
        .eq("knowledge_set_id", knowledgeSet.id),
      admin
        .from("campaign_creative_direction_readiness")
        .select("section_key, direction_id, brain_build_id, rule_version, rule_content_hash, direction_content_hash, readiness_state, stale_at, stale_reason")
        .eq("creative_brief_id", brief.id),
      admin
        .from("campaign_creative_foundation_snapshots")
        .select("id, version_number, status, brain_build_id, rule_version, rule_content_hash, snapshot_hash")
        .eq("creative_brief_id", brief.id)
        .order("version_number", { ascending: false }),
      admin
        .from("campaign_art_directions")
        .select("id, version, status, foundation_snapshot_id")
        .eq("campaign_pilot_id", campaignId),
    ]);

  for (const result of [sectionResult, directionResult, threadResult, evaluationResult, assetResult, sourceResult, readinessResult, snapshotResult, artDirectionResult]) {
    if (result.error) throw wrapSupabaseError(result.error, "Could not load Creative Strategy workspace");
  }

  const directionsBySection: CreativeIdeationWorkspace["directionsBySection"] = {};
  const approvedDirectionsBySection: CreativeIdeationWorkspace["approvedDirectionsBySection"] = {};
  const savedDirectionCountsBySection: CreativeIdeationWorkspace["savedDirectionCountsBySection"] = {};
  for (const row of (directionResult.data ?? []) as DirectionSchemaRow[]) {
    const item = directionFromSchemaRow(row);
    if (!item) continue;
    directionsBySection[item.sectionKey] = [
      ...(directionsBySection[item.sectionKey] ?? []),
      item,
    ];
    savedDirectionCountsBySection[item.sectionKey] =
      (savedDirectionCountsBySection[item.sectionKey] ?? 0) + 1;
    if (item.approvedAt) approvedDirectionsBySection[item.sectionKey] = item;
  }

  const approverIds = Array.from(
    new Set(
      Object.values(directionsBySection)
        .flat()
        .flatMap((direction) =>
          direction.approvedBy ? [direction.approvedBy] : [],
        ),
    ),
  );
  const approverResult = approverIds.length
    ? await admin
        .from("users_profile")
        .select("id, full_name, email")
        .in("id", approverIds)
    : { data: [], error: null };
  if (approverResult.error) {
    throw wrapSupabaseError(
      approverResult.error,
      "Could not load Strategy approvers",
    );
  }
  const approverNamesById = Object.fromEntries(
    ((approverResult.data ?? []) as Array<{
      email: string | null;
      full_name: string | null;
      id: string;
    }>).flatMap((profile) => {
      const name = profile.full_name?.trim() || profile.email?.trim();
      return name ? [[profile.id, name]] : [];
    }),
  );

  const evaluationRows = (evaluationResult.data ?? []) as Array<Record<string, unknown>>;
  const evaluationAgentRunIds = Array.from(new Set(evaluationRows.flatMap((row) =>
    typeof row.agent_run_id === "string" ? [row.agent_run_id] : [],
  )));
  const agentRunResult = evaluationAgentRunIds.length
    ? await admin
        .from("campaign_creative_agent_runs")
        .select("id, input_direction_content_hash")
        .in("id", evaluationAgentRunIds)
    : { data: [], error: null };
  if (agentRunResult.error) throw wrapSupabaseError(agentRunResult.error, "Could not load Creative Reflection versions");
  const inputHashByAgentRunId = new Map(
    ((agentRunResult.data ?? []) as Array<{ id: string; input_direction_content_hash: string | null }>).map(
      (row) => [row.id, row.input_direction_content_hash],
    ),
  );
  const directionById = new Map(
    Object.values(directionsBySection).flat().map((item) => [item.id, item]),
  );
  const evaluatedDirectionIds = evaluationRows.flatMap((row) =>
    typeof row.creative_direction_id === "string" ? [row.creative_direction_id] : [],
  );
  const directionIdsToHash = Array.from(new Set([
    ...evaluatedDirectionIds,
    ...Object.values(approvedDirectionsBySection).flatMap((direction) =>
      direction ? [direction.id] : [],
    ),
  ]));
  const currentDirectionHashes = new Map<string, string>();
  await Promise.all(directionIdsToHash.map(async (directionId) => {
    const item = directionById.get(directionId);
    if (!item) return;
    const { data, error } = await admin.rpc("campaign_creative_direction_content_hash", {
      p_title: item.title,
      p_content: item.content,
    });
    if (error || typeof data !== "string") throw wrapSupabaseError(error ?? new Error("Creative Direction hash was not returned."), "Could not verify Creative Reflection version");
    currentDirectionHashes.set(directionId, data);
  }));

  const readinessRows = (readinessResult.data ?? []) as FoundationReadinessRow[];
  const readyDirectionIdsBySection: CreativeIdeationWorkspace["foundationReadiness"]["readyDirectionIdsBySection"] = {};
  for (const row of readinessRows) {
    if (
      !isCreativeFoundationSectionKey(row.section_key) ||
      row.readiness_state !== "READY_FOR_VISUAL_DEVELOPMENT" ||
      row.brain_build_id !== applicableBrainBuild?.brain_build_id ||
      approvedDirectionsBySection[row.section_key]?.id !== row.direction_id
    ) {
      continue;
    }
    readyDirectionIdsBySection[row.section_key] = row.direction_id;
  }

  const sectionReadinessBySection: CreativeIdeationWorkspace["foundationReadiness"]["sectionReadinessBySection"] = {};
  for (const section of creativeFoundationSectionDefinitions) {
    if (readyDirectionIdsBySection[section.key]) {
      sectionReadinessBySection[section.key] = {
        state: "READY_FOR_VISUAL_DEVELOPMENT",
        staleAt: null,
        staleReason: null,
      };
      continue;
    }

    const latestStaleRow = readinessRows
      .filter(
        (row) =>
          row.section_key === section.key && row.readiness_state === "STALE",
      )
      .sort(
        (left, right) =>
          Date.parse(right.stale_at ?? "") - Date.parse(left.stale_at ?? ""),
      )[0];
    if (!latestStaleRow) continue;

    sectionReadinessBySection[section.key] = {
      state: "STALE",
      staleAt: latestStaleRow.stale_at,
      staleReason: latestStaleRow.stale_reason,
    };
  }

  const unhandledStaleReasons = new Set(
    Object.values(sectionReadinessBySection).flatMap((readiness) =>
      readiness?.state === "STALE" &&
      classifyStrategyStaleReason(readiness.staleReason) === "UNKNOWN"
        ? [readiness.staleReason]
        : [],
    ),
  );
  for (const staleReason of unhandledStaleReasons) {
    console.warn(
      "[creative-strategy] Unhandled stale_reason; using generic copy.",
      { campaignId, staleReason },
    );
  }

  const snapshots = (snapshotResult.data ?? []) as FoundationSnapshotRow[];
  // The current production schema may predate the versioned Strategy migration.
  // Treat a missing is_current column as the legacy selection rule until the
  // additive migration has been explicitly applied.
  const currentSnapshotFlagResult = snapshots.length
    ? await admin
        .from("campaign_creative_foundation_snapshots")
        .select("id")
        .eq("is_current", true)
        .eq("creative_brief_id", brief.id)
    : { data: [], error: null };
  const hasVersionedSnapshotSchema = !currentSnapshotFlagResult.error;
  const currentSnapshotIds = new Set(
    (currentSnapshotFlagResult.data ?? []).map((row) => String(row.id)),
  );

  const snapshotIds = snapshots.map((snapshot) => snapshot.id);
  const snapshotItemResult = snapshotIds.length
    ? await admin
        .from("campaign_creative_foundation_snapshot_items")
        .select("id, foundation_snapshot_id, section_key, direction_id, title_snapshot, content_snapshot, content_hash, rule_version, rule_content_hash")
        .in("foundation_snapshot_id", snapshotIds)
    : { data: [], error: null };
  if (snapshotItemResult.error) {
    throw wrapSupabaseError(
      snapshotItemResult.error,
      "Could not load Approved Strategy",
    );
  }
  const snapshotSectionKeys = new Map<string, string[]>();
  const snapshotItemBySnapshotAndSection = new Map<string, {
    directionId: string;
    title: string | null;
    content: string;
    contentHash: string;
    ruleVersion: string;
    ruleContentHash: string;
  }>();
  for (const row of (snapshotItemResult.data ?? []) as Array<{
    id: string;
    foundation_snapshot_id: string;
    section_key: string;
    direction_id: string;
    title_snapshot: string | null;
    content_snapshot: string;
    content_hash: string;
    rule_version: string;
    rule_content_hash: string;
  }>) {
    snapshotSectionKeys.set(row.foundation_snapshot_id, [
      ...(snapshotSectionKeys.get(row.foundation_snapshot_id) ?? []),
      row.section_key,
    ]);
    snapshotItemBySnapshotAndSection.set(
      `${row.foundation_snapshot_id}:${row.section_key}`,
      {
        directionId: row.direction_id,
        title: row.title_snapshot,
        content: row.content_snapshot,
        contentHash: row.content_hash,
        ruleVersion: row.rule_version,
        ruleContentHash: row.rule_content_hash,
      },
    );
  }
  const currentSnapshot = snapshots.find(
    (snapshot) =>
      snapshot.status === "READY" &&
      (!hasVersionedSnapshotSchema || currentSnapshotIds.has(snapshot.id)) &&
      isExactCreativeFoundationSectionSet(
        snapshotSectionKeys.get(snapshot.id) ?? [],
      ),
  ) ?? null;

  const foundationReview = await loadFoundationReview(admin, brief.id);

  const readyReadinessBySection = new Map(
    readinessRows.flatMap((readiness) =>
      readiness.readiness_state === "READY_FOR_VISUAL_DEVELOPMENT"
        ? [[readiness.section_key, readiness] as const]
        : [],
    ),
  );
  const pendingChanges = currentSnapshot
    ? creativeFoundationSectionDefinitions.flatMap(({ key }) => {
        const approvedDirection = approvedDirectionsBySection[key];
        const contentHash = approvedDirection
          ? currentDirectionHashes.get(approvedDirection.id)
          : null;
        const readiness = readyReadinessBySection.get(key);
        const snapshotItem = snapshotItemBySnapshotAndSection.get(
          `${currentSnapshot.id}:${key}`,
        );
        if (!approvedDirection || !contentHash || !readiness || !snapshotItem) {
          return [];
        }
        const change = deriveCreativeStrategyPendingChange({
          sectionKey: key,
          approvedDirection: {
            id: approvedDirection.id,
            title: approvedDirection.title,
            content: approvedDirection.content,
            contentHash,
          },
          readiness: {
            brainBuildId: readiness.brain_build_id,
            ruleVersion: readiness.rule_version,
            ruleContentHash: readiness.rule_content_hash,
          },
          snapshotItem,
          snapshotPins: {
            brainBuildId: currentSnapshot.brain_build_id,
            ruleVersion: currentSnapshot.rule_version,
            ruleContentHash: currentSnapshot.rule_content_hash,
          },
          currentBrainBuildNumber: applicableBrainBuild?.build_number ?? null,
        });
        return change ? [change] : [];
      })
    : [];
  const affectedArtifacts = currentSnapshot
    ? ((artDirectionResult.data ?? []) as Array<{
        foundation_snapshot_id: string;
        id: string;
        status: string;
        version: number;
      }>).flatMap((artifact) =>
        artifact.foundation_snapshot_id === currentSnapshot.id &&
        artifact.status !== "STALE"
          ? [{
              id: artifact.id,
              version: artifact.version,
              status: artifact.status,
            }]
          : [],
      )
    : [];

  const threads = (threadResult.data ?? []) as Array<{ id: string; section_key: string | null }>;
  const threadIds = threads.map((thread) => thread.id);
  const messageResult = threadIds.length
    ? await admin
        .from("campaign_creative_messages")
        .select("id, thread_id, role, content, sources, created_at")
        .in("thread_id", threadIds)
        .is("archived_at", null)
        .order("created_at")
    : { data: [], error: null };
  if (messageResult.error) throw wrapSupabaseError(messageResult.error, "Could not load Brainstorm history");

  const messagesBySection: CreativeIdeationWorkspace["messagesBySection"] = {};
  const sectionByThread = new Map(threads.map((thread) => [thread.id, thread.section_key]));
  for (const row of (messageResult.data ?? []) as Array<Record<string, unknown>>) {
    const sectionKey = sectionByThread.get(String(row.thread_id));
    if (!sectionKey || !isCreativeFoundationSectionKey(sectionKey)) continue;
    const message: CreativeMessage = {
      id: String(row.id),
      role: row.role === "USER" ? "USER" : "ASSISTANT",
      content: String(row.content),
      sources: sources(row.sources),
      createdAt: String(row.created_at),
    };
    messagesBySection[sectionKey] = [...(messagesBySection[sectionKey] ?? []), message];
  }

  const assets = await Promise.all(
    ((assetResult.data ?? []) as Array<Record<string, unknown>>).map(async (row): Promise<CreativeAsset> => {
      const { data } = await admin.storage
        .from("campaign-creative-assets")
        .createSignedUrl(String(row.storage_path), 60 * 60);
      return {
        id: String(row.id),
        originalName: String(row.original_name),
        mimeType: String(row.mime_type),
        caption: typeof row.caption === "string" ? row.caption : null,
        altText: typeof row.alt_text === "string" ? row.alt_text : null,
        sortOrder: Number(row.sort_order),
        signedUrl: data?.signedUrl ?? null,
      };
    }),
  );

  return {
    campaign: { id: campaignWorkspace.campaign.id, name: campaignWorkspace.campaign.name },
    brand: campaignWorkspace.brand,
    knowledgeSet: {
      id: knowledgeSet.id,
      brainBuildId: applicableBrainBuild?.brain_build_id ?? null,
      brainBuildNumber: applicableBrainBuild?.build_number ?? null,
      vectorStoreId: knowledgeSet.vector_store_id,
      readySourceCount: ((sourceResult.data ?? []) as Array<{ ingestion_status: string }>).filter(
        (source) => source.ingestion_status === "READY",
      ).length,
      expectedSourceCount: 5,
    },
    brief: {
      id: brief.id,
      status: brief.status,
      languageCode: brief.language_code,
      approvedAt: brief.approved_at,
    },
    sections: ((sectionResult.data ?? []) as Array<Record<string, unknown>>).flatMap(
      (row): CreativeBriefSection[] => {
        const key = String(row.section_key);
        return isCreativeFoundationSectionKey(key)
          ? [{
              id: String(row.id),
              key,
              content: String(row.content ?? ""),
              markedDone: Boolean(row.marked_done),
              sortOrder: Number(row.sort_order),
            }]
          : [];
      },
    ),
    directionsBySection,
    approvedDirectionsBySection,
    approverNamesById,
    savedDirectionCountsBySection,
    foundationReadiness: {
      readyDirectionIdsBySection,
      sectionReadinessBySection,
      readySectionCount: Object.keys(readyDirectionIdsBySection).length,
      requiredSectionCount: creativeFoundationSectionDefinitions.length,
      currentSnapshot: currentSnapshot
        ? {
            id: currentSnapshot.id,
            version: currentSnapshot.version_number,
            hash: currentSnapshot.snapshot_hash,
            brainBuildId: currentSnapshot.brain_build_id,
            ruleVersion: currentSnapshot.rule_version,
            ruleContentHash: currentSnapshot.rule_content_hash,
          }
        : null,
      hasHistoricalSnapshot: snapshots.length > 0,
      pendingChanges,
      canPublish:
        Object.keys(readyDirectionIdsBySection).length ===
          creativeFoundationSectionDefinitions.length &&
        pendingChanges.length > 0,
      affectedArtifacts,
    },
    foundationReview,
    messagesBySection,
    evaluations: evaluationRows.flatMap(
      (row): CreativeEvaluation[] => {
        const rawKey = row.section_key;
        const sectionKey = rawKey === null ? null : String(rawKey);
        if (sectionKey !== null && !isCreativeFoundationSectionKey(sectionKey)) return [];
        const directionId = typeof row.creative_direction_id === "string"
          ? row.creative_direction_id
          : null;
        if (directionId) {
          const agentRunId = typeof row.agent_run_id === "string" ? row.agent_run_id : null;
          const inputHash = agentRunId ? inputHashByAgentRunId.get(agentRunId) : null;
          if (!inputHash || currentDirectionHashes.get(directionId) !== inputHash) return [];
        }
        return [{
          id: String(row.id),
          creativeDirectionId: directionId,
          sectionKey,
          status: row.status as CreativeEvaluation["status"],
          explanation: String(row.explanation),
          violatedCriteria: Array.isArray(row.violated_criteria)
            ? row.violated_criteria.filter((criterion): criterion is string => typeof criterion === "string")
            : [],
          evidenceSource: typeof row.evidence_source === "string" ? row.evidence_source : null,
          sources: sources(row.sources),
          confidence: typeof row.confidence === "number" ? row.confidence : null,
          resolvedAt: typeof row.resolved_at === "string" ? row.resolved_at : null,
          createdAt: String(row.created_at),
        }];
      },
    ),
    assets,
    gate: creativeIdeationGate(
      campaignWorkspace,
      Boolean(applicableBrainBuild),
    ),
  };
}

export async function requireEditableCreativeBrief(campaignId: string) {
  if (!isUuid(campaignId)) {
    throw new DomainError("CREATIVE_BRIEF_NOT_FOUND", "Strategy was not found.");
  }
  const admin = createAdminClient();
  const [campaignResult, applicableBrainBuild] = await Promise.all([
    admin
      .from("campaign_pilots")
      .select("id, brand_id, campaign_creative_briefs(id, status)")
      .eq("id", campaignId)
      .maybeSingle(),
    getCurrentApplicableCampaignBrainBuild(campaignId),
  ]);
  if (campaignResult.error) {
    throw wrapSupabaseError(campaignResult.error, "Could not load Campaign Pilot");
  }
  if (!campaignResult.data) {
    throw new DomainError("CREATIVE_BRIEF_NOT_FOUND", "Strategy was not found.");
  }

  const campaign = campaignResult.data as EditableCreativeBriefCampaignRow;
  let brief = campaignBrief(campaign);
  if (!brief) {
    const preparedKnowledgeSet = await ensureKnowledgeSet(
      campaignId,
      campaign.brand_id,
      applicableBrainBuild?.vector_store_id ?? null,
    );
    if (preparedKnowledgeSet.vectorStoreChanged) {
      await archiveCreativeOutputsForKnowledgeRepair({
        campaignId,
        archivedBy: null,
        reason: "Campaign Brain dependency changed.",
      });
    }
    brief = await ensureBrief(campaignId, preparedKnowledgeSet.knowledgeSet.id);
  }

  const unlocked =
    Boolean(applicableBrainBuild) || isCreativeIdeationTestBypassEnabled();
  if (!unlocked) {
    throw new DomainError("CREATIVE_BRIEF_LOCKED", "Campaign Knowledge must be approved first.");
  }
  if (brief.status === "APPROVED") {
    throw new DomainError("CREATIVE_BRIEF_APPROVED", "The Approved Strategy is read-only.");
  }
  return {
    brief: { id: brief.id, status: brief.status },
    knowledgeSet: {
      brainBuildId: applicableBrainBuild?.brain_build_id ?? null,
      brainBuildNumber: applicableBrainBuild?.build_number ?? null,
      vectorStoreId: applicableBrainBuild?.vector_store_id ?? null,
    },
  } satisfies EditableCreativeBriefGate;
}

export async function getCreativeIdeationWorkspaceAfterEditableGate(
  campaignId: string,
) {
  const workspace = await getCreativeIdeationWorkspace(campaignId);
  if (!workspace) {
    throw new DomainError("CREATIVE_BRIEF_NOT_FOUND", "Strategy was not found.");
  }
  return workspace;
}

export async function hasReadyCreativeFoundationSnapshot(
  campaignId: string,
  creativeBriefId: string,
) {
  const { data, error } = await createAdminClient()
    .from("campaign_creative_foundation_snapshots")
    .select(
      "id, version_number, status, campaign_creative_foundation_snapshot_items(section_key)",
    )
    .eq("campaign_pilot_id", campaignId)
    .eq("creative_brief_id", creativeBriefId)
    .order("version_number", { ascending: false });
  if (error) {
    throw wrapSupabaseError(error, "Could not load Approved Strategy");
  }
  return ((data ?? []) as Array<{
    status: string;
    campaign_creative_foundation_snapshot_items:
      | Array<{ section_key: string }>
      | null;
  }>).some(
    (snapshot) =>
      snapshot.status === "READY" &&
      isExactCreativeFoundationSectionSet(
        (snapshot.campaign_creative_foundation_snapshot_items ?? []).map(
          (item) => item.section_key,
        ),
      ),
  );
}

/**
 * Keeps historically generated text for audit while removing it from the
 * active workspace after a Campaign Knowledge repair. Resetting response ids
 * prevents a later request from continuing a stale OpenAI conversation.
 */
export async function archiveCreativeOutputsForKnowledgeRepair({
  campaignId,
  archivedBy,
  reason,
}: {
  campaignId: string;
  archivedBy: string | null;
  reason: string;
}) {
  const admin = createAdminClient();
  const { data: briefData, error: briefError } = await admin
    .from("campaign_creative_briefs")
    .select("id")
    .eq("campaign_pilot_id", campaignId)
    .maybeSingle();
  if (briefError) throw wrapSupabaseError(briefError, "Could not archive stale Creative outputs");
  const brief = briefData as { id: string } | null;
  if (!brief) return { messagesArchived: 0, evaluationsArchived: 0 };

  const { data: threadData, error: threadQueryError } = await admin
    .from("campaign_creative_threads")
    .select("id")
    .eq("creative_brief_id", brief.id);
  if (threadQueryError) throw wrapSupabaseError(threadQueryError, "Could not archive stale Creative outputs");
  const threadIds = (threadData ?? []).map((thread) => String((thread as { id: string }).id));
  const archivedAt = new Date().toISOString();
  const archive = { archived_at: archivedAt, archived_by: archivedBy, archived_reason: reason };
  const [messageResult, evaluationResult, resetThreadResult] = await Promise.all([
    threadIds.length
      ? admin.from("campaign_creative_messages").update(archive).in("thread_id", threadIds).is("archived_at", null).select("id")
      : Promise.resolve({ data: [], error: null }),
    admin.from("campaign_creative_evaluations").update(archive).eq("creative_brief_id", brief.id).is("archived_at", null).select("id"),
    admin
      .from("campaign_creative_threads")
      .update({ openai_previous_response_id: null, updated_at: archivedAt })
      .eq("creative_brief_id", brief.id),
  ]);
  for (const result of [messageResult, evaluationResult, resetThreadResult]) {
    if (result.error) throw wrapSupabaseError(result.error, "Could not archive stale Creative outputs");
  }
  return {
    messagesArchived: messageResult.data?.length ?? 0,
    evaluationsArchived: evaluationResult.data?.length ?? 0,
  };
}
