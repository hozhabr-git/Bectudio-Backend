"use server";

import { revalidatePath } from "next/cache";

import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
import {
  commonDirectionColumns,
  directionFromSchemaRow,
  isApprovedDirectionRpcUnavailable,
  isLegacyDirectionInsertRequired,
  legacyDirectionColumns,
  preferredDirectionReadColumns,
  recordDirectionReadSchemaResult,
  type DirectionSchemaRow,
} from "@/features/campaign-studio/creative-ideation/direction-schema-compat";
import {
  getCreativeIdeationWorkspace,
  hasReadyCreativeFoundationSnapshot,
  requireEditableCreativeBrief,
} from "@/features/campaign-studio/creative-ideation/services";
import {
  isCreativeFoundationSectionKey,
  type CreativeDirection,
  type CreativeBriefSectionKey,
} from "@/features/campaign-studio/creative-ideation/types";
import { DomainError, isDomainError } from "@/lib/errors";
import { logServerError } from "@/lib/logging/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/utils";

const pathFor = (campaignId: string) =>
  `/campaign-studio/${campaignId}/creative-ideation`;

function safeMessage(error: unknown, fallback: string) {
  return isDomainError(error) ? error.message : fallback;
}

type PersistCreativeDirectionInput = {
  creativeBriefId: string;
  sectionKey: CreativeBriefSectionKey;
  title: string | null;
  content: string;
  origin: CreativeDirection["origin"];
  sourceMessageId: string | null;
  createdBy: string;
  dedupeBySourceMessage: boolean;
};

async function persistCreativeDirection(
  admin: ReturnType<typeof createAdminClient>,
  input: PersistCreativeDirectionInput,
) {
  const baseRow = {
    creative_brief_id: input.creativeBriefId,
    section_key: input.sectionKey,
    title: input.title,
    content: input.content,
    origin: input.origin,
    source_message_id: input.sourceMessageId,
    created_by: input.createdBy,
  };
  const write = (useLegacyContract: boolean) => {
    const row = useLegacyContract
      ? {
          ...baseRow,
          development_state: "EXPLORED",
          is_selected: false,
        }
      : baseRow;
    const mutation = input.dedupeBySourceMessage
      ? admin.from("campaign_creative_directions").upsert(row, {
          ignoreDuplicates: true,
          onConflict: "source_message_id",
        })
      : admin.from("campaign_creative_directions").insert(row);
    const selected = mutation.select(
      useLegacyContract ? legacyDirectionColumns : commonDirectionColumns,
    );
    return input.dedupeBySourceMessage
      ? selected.maybeSingle()
      : selected.single();
  };

  let result = await write(false);
  if (result.error && isLegacyDirectionInsertRequired(result.error)) {
    result = await write(true);
  }
  if (result.error) throw result.error;
  return result.data as DirectionSchemaRow | null;
}

async function getDirection(
  creativeBriefId: string,
  directionId: string,
): Promise<CreativeDirection> {
  const admin = createAdminClient();
  const runQuery = (columns: string) =>
    admin
      .from("campaign_creative_directions")
      .select(columns)
      .eq("creative_brief_id", creativeBriefId)
      .eq("id", directionId)
      .single();
  let result = await runQuery(preferredDirectionReadColumns());
  if (recordDirectionReadSchemaResult(result.error)) {
    result = await runQuery(legacyDirectionColumns);
  }
  if (result.error) throw result.error;
  const direction = directionFromSchemaRow(
    result.data as unknown as DirectionSchemaRow,
  );
  if (!direction) throw new Error("Creative Direction was not returned.");
  return direction;
}

async function getDirectionBySourceMessage(
  creativeBriefId: string,
  sectionKey: CreativeBriefSectionKey,
  sourceMessageId: string,
): Promise<CreativeDirection | null> {
  const admin = createAdminClient();
  const runQuery = (columns: string) =>
    admin
      .from("campaign_creative_directions")
      .select(columns)
      .eq("creative_brief_id", creativeBriefId)
      .eq("section_key", sectionKey)
      .eq("origin", "COPILOT")
      .eq("source_message_id", sourceMessageId)
      .maybeSingle();
  let result = await runQuery(preferredDirectionReadColumns());
  if (recordDirectionReadSchemaResult(result.error)) {
    result = await runQuery(legacyDirectionColumns);
  }
  if (result.error) throw result.error;
  return result.data
    ? directionFromSchemaRow(result.data as unknown as DirectionSchemaRow)
    : null;
}

async function getCopilotSourceMessage(
  creativeBriefId: string,
  sectionKey: CreativeBriefSectionKey,
  assistantMessageId: string,
  expected: {
    campaignId: string;
    brainBuildId: string | null;
    campaignVectorStoreId: string | null;
    requireSufficientEvidence: boolean;
  },
) {
  const admin = createAdminClient();
  const { data: threadData, error: threadError } = await admin
    .from("campaign_creative_threads")
    .select("id")
    .eq("creative_brief_id", creativeBriefId)
    .eq("section_key", sectionKey)
    .eq("agent_kind", "BRAINSTORMER")
    .single();
  if (threadError) throw threadError;
  const thread = threadData as { id: string };
  const { data, error } = await admin
    .from("campaign_creative_messages")
    .select("id, content, sources, agent_run_id")
    .eq("id", assistantMessageId)
    .eq("thread_id", thread.id)
    .eq("role", "ASSISTANT")
    .is("archived_at", null)
    .single();
  if (error) throw error;
  const message = data as {
    id: string;
    content: string;
    sources: unknown[];
    agent_run_id: string | null;
  };
  if (!message.agent_run_id) {
    throw new DomainError(
      "CREATIVE_DIRECTION_ORPHANED_SOURCE",
      "This Direction is not connected to a valid generation run. Brainstorm a new Direction.",
    );
  }

  const { data: runData, error: runError } = await admin
    .from("campaign_creative_agent_runs")
    .select("campaign_pilot_id, creative_brief_id, agent_kind, brain_build_id, campaign_vector_store_id, rule_version, rule_content_hash, evidence_status, evidence_refs, status")
    .eq("id", message.agent_run_id)
    .single();
  if (runError) throw runError;
  const run = runData as {
    campaign_pilot_id: string;
    creative_brief_id: string;
    agent_kind: string;
    brain_build_id: string;
    campaign_vector_store_id: string;
    rule_version: string;
    rule_content_hash: string;
    evidence_status: string | null;
    evidence_refs: unknown[];
    status: string;
  };

  const { data: ruleData, error: ruleError } = await admin
    .from("campaign_creative_foundation_rule_versions")
    .select("version, content_hash")
    .eq("is_current", true)
    .single();
  if (ruleError) throw ruleError;
  const rule = ruleData as { version: string; content_hash: string };

  if (
    run.campaign_pilot_id !== expected.campaignId ||
    run.creative_brief_id !== creativeBriefId ||
    run.agent_kind !== "BRAINSTORMER" ||
    run.status !== "COMPLETED" ||
    run.brain_build_id !== expected.brainBuildId ||
    run.campaign_vector_store_id !== expected.campaignVectorStoreId ||
    run.rule_version !== rule.version ||
    run.rule_content_hash !== rule.content_hash
  ) {
    throw new DomainError(
      "CREATIVE_DIRECTION_STALE_SOURCE",
      "این پیشنهاد با Campaign Brain یا قوانین فعلی ساخته نشده است. لطفاً پیشنهاد تازه‌ای تولید کنید.",
    );
  }
  if (
    !Array.isArray(run.evidence_refs) ||
    JSON.stringify(message.sources) !== JSON.stringify(run.evidence_refs)
  ) {
    throw new DomainError(
      "CREATIVE_DIRECTION_EVIDENCE_MISMATCH",
      "This suggestion is no longer connected to its original Campaign Knowledge evidence. Generate a new suggestion.",
    );
  }
  if (
    expected.requireSufficientEvidence &&
    (run.evidence_status !== "SUFFICIENT" || run.evidence_refs.length === 0)
  ) {
    throw new DomainError(
      "CREATIVE_DIRECTION_INSUFFICIENT_EVIDENCE",
      "این پیشنهاد شواهد کافی از Campaign Knowledge ندارد و قابل تأیید نیست. لطفاً پیشنهاد تازه‌ای تولید کنید.",
    );
  }
  return message;
}

export async function saveCopilotDirectionAction(input: {
  campaignId: string;
  sectionKey: CreativeBriefSectionKey;
  assistantMessageId: string;
}) {
  if (
    !isUuid(input.campaignId) ||
    !isUuid(input.assistantMessageId) ||
    !isCreativeFoundationSectionKey(input.sectionKey)
  ) {
    return {
      ok: false as const,
      message: "This Direction could not be verified.",
    };
  }

  try {
    const { profile } = await requireCampaignStudioPilotUser(
      pathFor(input.campaignId),
    );
    const workspace = await requireEditableCreativeBrief(input.campaignId);
    const admin = createAdminClient();
    const message = await getCopilotSourceMessage(
      workspace.brief.id,
      input.sectionKey,
      input.assistantMessageId,
      {
        campaignId: input.campaignId,
        brainBuildId: workspace.knowledgeSet.brainBuildId,
        campaignVectorStoreId: workspace.knowledgeSet.vectorStoreId,
        requireSufficientEvidence: true,
      },
    );

    const existingDirection = await getDirectionBySourceMessage(
      workspace.brief.id,
      input.sectionKey,
      message.id,
    );
    if (existingDirection) {
      return { ok: true as const, direction: existingDirection };
    }

    const directionData = await persistCreativeDirection(admin, {
      creativeBriefId: workspace.brief.id,
      sectionKey: input.sectionKey,
      title: null,
      content: message.content,
      origin: "COPILOT",
      sourceMessageId: message.id,
      createdBy: profile.id,
      dedupeBySourceMessage: true,
    });
    if (!directionData) {
      const concurrentDirection = await getDirectionBySourceMessage(
        workspace.brief.id,
        input.sectionKey,
        message.id,
      );
      if (concurrentDirection) {
        revalidatePath(pathFor(input.campaignId));
        return { ok: true as const, direction: concurrentDirection };
      }
    }
    if (!directionData) {
      throw new Error("Saved direction was not returned.");
    }

    const direction = directionFromSchemaRow(
      directionData as DirectionSchemaRow,
    );
    if (!direction) throw new Error("Saved direction was not returned.");
    revalidatePath(pathFor(input.campaignId));
    return { ok: true as const, direction };
  } catch (error) {
    logServerError({
      label: "[creative-ideation] save Copilot direction failed",
      error,
      metadata: {
        campaignId: input.campaignId,
        sectionKey: input.sectionKey,
      },
    });
    return {
      ok: false as const,
      message: safeMessage(
        error,
        "We couldn’t save this Creative Direction. Try again.",
      ),
    };
  }
}

export async function developCopilotDirectionAction(input: {
  campaignId: string;
  sectionKey: CreativeBriefSectionKey;
  assistantMessageId: string;
}) {
  if (
    !isUuid(input.campaignId) ||
    !isUuid(input.assistantMessageId) ||
    !isCreativeFoundationSectionKey(input.sectionKey)
  ) {
    return {
      ok: false as const,
      message: "This Direction could not be verified.",
    };
  }

  try {
    const { profile } = await requireCampaignStudioPilotUser(
      pathFor(input.campaignId),
    );
    const workspace = await requireEditableCreativeBrief(input.campaignId);
    const admin = createAdminClient();
    const message = await getCopilotSourceMessage(
      workspace.brief.id,
      input.sectionKey,
      input.assistantMessageId,
      {
        campaignId: input.campaignId,
        brainBuildId: workspace.knowledgeSet.brainBuildId,
        campaignVectorStoreId: workspace.knowledgeSet.vectorStoreId,
        requireSufficientEvidence: false,
      },
    );
    const existingDirection = await getDirectionBySourceMessage(
      workspace.brief.id,
      input.sectionKey,
      input.assistantMessageId,
    );
    if (existingDirection) {
      return { ok: true as const, direction: existingDirection };
    }
    const data = await persistCreativeDirection(admin, {
      creativeBriefId: workspace.brief.id,
      sectionKey: input.sectionKey,
      title: null,
      content: message.content,
      origin: "COPILOT",
      sourceMessageId: message.id,
      createdBy: profile.id,
      dedupeBySourceMessage: true,
    });

    const persisted = data
      ? directionFromSchemaRow(data as DirectionSchemaRow)
      : await getDirectionBySourceMessage(
          workspace.brief.id,
          input.sectionKey,
          input.assistantMessageId,
        );
    if (!persisted) throw new Error("Direction was not returned.");
    revalidatePath(pathFor(input.campaignId));
    return { ok: true as const, direction: persisted };
  } catch (error) {
    logServerError({
      label: "[creative-ideation] develop Copilot direction failed",
      error,
      metadata: {
        campaignId: input.campaignId,
        sectionKey: input.sectionKey,
      },
    });
    return {
      ok: false as const,
      message: safeMessage(
        error,
        "We couldn’t develop this Creative Direction. Try again.",
      ),
    };
  }
}

export async function addUserCreativeDirectionAction(input: {
  campaignId: string;
  sectionKey: CreativeBriefSectionKey;
  title?: string | null;
  content: string;
}) {
  if (!isUuid(input.campaignId) || !isCreativeFoundationSectionKey(input.sectionKey)) {
    return {
      ok: false as const,
      message: "This Creative Direction could not be verified.",
    };
  }
  const title = input.title?.trim().slice(0, 200) || null;
  const content = input.content.trim().slice(0, 20_000);
  if (!content) {
    return {
      ok: false as const,
      message: "Add the Creative Direction you want to save.",
    };
  }

  try {
    const { profile } = await requireCampaignStudioPilotUser(
      pathFor(input.campaignId),
    );
    const workspace = await requireEditableCreativeBrief(input.campaignId);
    const admin = createAdminClient();
    const data = await persistCreativeDirection(admin, {
      creativeBriefId: workspace.brief.id,
      sectionKey: input.sectionKey,
      title,
      content,
      origin: "USER",
      sourceMessageId: null,
      createdBy: profile.id,
      dedupeBySourceMessage: false,
    });
    if (!data) throw new Error("Creative Direction was not returned.");
    revalidatePath(pathFor(input.campaignId));
    const direction = directionFromSchemaRow(data as DirectionSchemaRow);
    if (!direction) throw new Error("Creative Direction was not returned.");
    return { ok: true as const, direction };
  } catch (error) {
    logServerError({
      label: "[creative-ideation] add user direction failed",
      error,
      metadata: {
        campaignId: input.campaignId,
        sectionKey: input.sectionKey,
      },
    });
    return {
      ok: false as const,
      message: safeMessage(
        error,
        "We couldn’t save this Creative Direction. Try again.",
      ),
    };
  }
}

export async function updateCreativeDirectionAction(input: {
  campaignId: string;
  sectionKey: CreativeBriefSectionKey;
  directionId: string;
  expectedUpdatedAt: string;
  title?: string | null;
  content: string;
}) {
  if (
    !isUuid(input.campaignId) ||
    !isUuid(input.directionId) ||
    !isCreativeFoundationSectionKey(input.sectionKey) ||
    !input.expectedUpdatedAt ||
    Number.isNaN(Date.parse(input.expectedUpdatedAt))
  ) {
    return {
      ok: false as const,
      message: "This Creative Direction could not be verified.",
    };
  }
  const title = input.title?.trim().slice(0, 200) || null;
  const content = input.content.trim().slice(0, 20_000);
  if (!content) {
    return {
      ok: false as const,
      message: "Add the Creative Direction you want to save.",
    };
  }

  try {
    const { profile } = await requireCampaignStudioPilotUser(pathFor(input.campaignId));
    const workspace = await requireEditableCreativeBrief(input.campaignId);
    const admin = createAdminClient();
    const hasReadySnapshot = await hasReadyCreativeFoundationSnapshot(
      input.campaignId,
      workspace.brief.id,
    );
    if (hasReadySnapshot) {
      // A published Strategy is immutable. Editing after V1 creates a fresh
      // candidate that can be proposed into the open multi-section update.
      const copied = await persistCreativeDirection(admin, {
        creativeBriefId: workspace.brief.id,
        sectionKey: input.sectionKey,
        title,
        content,
        origin: "USER",
        sourceMessageId: null,
        createdBy: profile.id,
        dedupeBySourceMessage: false,
      });
      const direction = copied
        ? directionFromSchemaRow(copied as DirectionSchemaRow)
        : null;
      if (!direction) throw new Error("Creative Direction revision was not created.");
      revalidatePath(pathFor(input.campaignId));
      return { ok: true as const, direction };
    }
    const result = await admin.rpc(
      "update_campaign_creative_direction_atomic",
      {
        p_creative_brief_id: workspace.brief.id,
        p_section_key: input.sectionKey,
        p_direction_id: input.directionId,
        p_expected_updated_at: input.expectedUpdatedAt,
        p_title: title,
        p_content: content,
      },
    );
    let direction: CreativeDirection;
    if (
      result.error &&
      isApprovedDirectionRpcUnavailable(
        result.error,
        "update_campaign_creative_direction_atomic",
      )
    ) {
      const { data: existingData, error: existingError } = await admin
        .from("campaign_creative_directions")
        .select(legacyDirectionColumns)
        .eq("creative_brief_id", workspace.brief.id)
        .eq("section_key", input.sectionKey)
        .eq("id", input.directionId)
        .eq("updated_at", input.expectedUpdatedAt)
        .single();
      if (existingError) throw existingError;
      const existing = existingData as DirectionSchemaRow;
      const wasApproved =
        existing.is_selected === true &&
        existing.development_state === "REFINED";
      const nextUpdatedAt = new Date().toISOString();
      const { data: updatedData, error: updateError } = await admin
        .from("campaign_creative_directions")
        .update({
          title,
          content,
          development_state: "EXPLORED",
          is_selected: false,
          updated_at: nextUpdatedAt,
        })
        .eq("creative_brief_id", workspace.brief.id)
        .eq("section_key", input.sectionKey)
        .eq("id", input.directionId)
        .eq("updated_at", input.expectedUpdatedAt)
        .select(legacyDirectionColumns)
        .single();
      if (updateError) throw updateError;
      if (wasApproved) {
        const { error: sectionError } = await admin
          .from("campaign_creative_brief_sections")
          .update({ content: "", updated_at: nextUpdatedAt })
          .eq("creative_brief_id", workspace.brief.id)
          .eq("section_key", input.sectionKey)
          .eq("content", existing.content);
        if (sectionError) throw sectionError;
      }
      const compatibleDirection = directionFromSchemaRow(
        updatedData as DirectionSchemaRow,
      );
      if (!compatibleDirection) {
        throw new Error("Creative Direction was not updated.");
      }
      direction = compatibleDirection;
    } else {
      if (result.error || result.data !== input.directionId) {
        throw result.error ?? new Error("Creative Direction was not updated.");
      }
      direction = await getDirection(workspace.brief.id, input.directionId);
    }

    revalidatePath(pathFor(input.campaignId));
    return { ok: true as const, direction };
  } catch (error) {
    logServerError({
      label: "[creative-ideation] update direction failed",
      error,
      metadata: {
        campaignId: input.campaignId,
        sectionKey: input.sectionKey,
      },
    });
    return {
      ok: false as const,
      message: safeMessage(
        error,
        "We couldn’t save this Creative Direction. Try again.",
      ),
    };
  }
}

export async function approveCreativeDirectionAction(input: {
  campaignId: string;
  sectionKey: CreativeBriefSectionKey;
  directionId: string;
}) {
  if (
    !isUuid(input.campaignId) ||
    !isUuid(input.directionId) ||
    !isCreativeFoundationSectionKey(input.sectionKey)
  ) {
    return {
      ok: false as const,
      message: "This Creative Direction could not be approved.",
    };
  }

  try {
    const { profile } = await requireCampaignStudioPilotUser(
      pathFor(input.campaignId),
    );
    const workspace = await requireEditableCreativeBrief(input.campaignId);
    const admin = createAdminClient();
    let result = await admin.rpc(
      "approve_campaign_creative_direction_atomic",
      {
        p_creative_brief_id: workspace.brief.id,
        p_section_key: input.sectionKey,
        p_direction_id: input.directionId,
        p_approved_by: profile.id,
      },
    );
    if (
      result.error &&
      isApprovedDirectionRpcUnavailable(
        result.error,
        "approve_campaign_creative_direction_atomic",
      )
    ) {
      const { error: refineError } = await admin
        .from("campaign_creative_directions")
        .update({ development_state: "REFINED" })
        .eq("creative_brief_id", workspace.brief.id)
        .eq("section_key", input.sectionKey)
        .eq("id", input.directionId);
      if (refineError) throw refineError;
      result = await admin.rpc("select_campaign_creative_direction_atomic", {
        p_creative_brief_id: workspace.brief.id,
        p_section_key: input.sectionKey,
        p_direction_id: input.directionId,
      });
    }
    if (result.error || result.data !== input.directionId) {
      throw result.error ?? new Error("Direction was not approved.");
    }
    const direction = await getDirection(workspace.brief.id, input.directionId);
    const readinessResult = await admin.rpc(
      "mark_campaign_creative_direction_ready_atomic",
      {
        p_campaign_pilot_id: input.campaignId,
        p_creative_brief_id: workspace.brief.id,
        p_section_key: input.sectionKey,
        p_direction_id: input.directionId,
        p_ready_by: profile.id,
      },
    );
    if (readinessResult.error || typeof readinessResult.data !== "string") {
      revalidatePath(pathFor(input.campaignId));
      return {
        ok: true as const,
        direction,
        readinessError: safeMessage(
          readinessResult.error,
          "The Direction was approved, but its current provenance could not be confirmed.",
        ),
      };
    }
    revalidatePath(pathFor(input.campaignId));
    return {
      ok: true as const,
      direction,
      readinessId: readinessResult.data,
    };
  } catch (error) {
    logServerError({
      label: "[creative-ideation] approve direction failed",
      error,
      metadata: {
        campaignId: input.campaignId,
        sectionKey: input.sectionKey,
      },
    });
    return {
      ok: false as const,
      message: safeMessage(
        error,
        "We couldn’t approve this Creative Direction. Try again.",
      ),
    };
  }
}

export async function clearApprovedCreativeDirectionAction(input: {
  campaignId: string;
  sectionKey: CreativeBriefSectionKey;
}) {
  if (!isUuid(input.campaignId) || !isCreativeFoundationSectionKey(input.sectionKey)) {
    return {
      ok: false as const,
      message: "This Creative Direction approval could not be removed.",
    };
  }

  try {
    const { profile } = await requireCampaignStudioPilotUser(
      pathFor(input.campaignId),
    );
    const workspace = await requireEditableCreativeBrief(input.campaignId);
    const admin = createAdminClient();
    let result = await admin.rpc(
      "approve_campaign_creative_direction_atomic",
      {
        p_creative_brief_id: workspace.brief.id,
        p_section_key: input.sectionKey,
        p_direction_id: null,
        p_approved_by: profile.id,
      },
    );
    if (
      result.error &&
      isApprovedDirectionRpcUnavailable(
        result.error,
        "approve_campaign_creative_direction_atomic",
      )
    ) {
      result = await admin.rpc("select_campaign_creative_direction_atomic", {
        p_creative_brief_id: workspace.brief.id,
        p_section_key: input.sectionKey,
        p_direction_id: null,
      });
    }
    if (result.error) throw result.error;
    revalidatePath(pathFor(input.campaignId));
    return { ok: true as const };
  } catch (error) {
    logServerError({
      label: "[creative-ideation] clear direction approval failed",
      error,
      metadata: {
        campaignId: input.campaignId,
        sectionKey: input.sectionKey,
      },
    });
    return {
      ok: false as const,
      message: safeMessage(
        error,
        "We couldn’t remove approval from this Creative Direction. Try again.",
      ),
    };
  }
}

export async function proposeCreativeStrategyUpdateAction(input: {
  campaignId: string;
  sectionKey: CreativeBriefSectionKey;
  directionId: string;
}) {
  if (!isUuid(input.campaignId) || !isUuid(input.directionId) || !isCreativeFoundationSectionKey(input.sectionKey)) {
    return { ok: false as const, message: "This Strategy update could not be verified." };
  }
  try {
    const { profile } = await requireCampaignStudioPilotUser(pathFor(input.campaignId));
    const workspace = await getCreativeIdeationWorkspace(input.campaignId);
    const currentSnapshot = workspace?.foundationReadiness.currentSnapshot;
    if (!workspace || !currentSnapshot || !currentSnapshot.hash) {
      return { ok: false as const, message: "Approve the initial Strategy before proposing an update." };
    }
    const direction = await getDirection(workspace.brief.id, input.directionId);
    const admin = createAdminClient();
    const { data: contentHash, error: hashError } = await admin.rpc(
      "campaign_creative_direction_content_hash",
      { p_title: direction.title, p_content: direction.content },
    );
    if (hashError || typeof contentHash !== "string") throw hashError ?? new Error("Direction hash was not returned.");
    const { error } = await admin.rpc(
      "upsert_campaign_creative_strategy_change_item_atomic",
      {
        p_campaign_pilot_id: input.campaignId,
        p_creative_brief_id: workspace.brief.id,
        p_base_snapshot_id: currentSnapshot.id,
        p_base_snapshot_hash: currentSnapshot.hash,
        p_section_key: input.sectionKey,
        p_proposed_direction_id: input.directionId,
        p_proposed_content_hash: contentHash,
        p_created_by: profile.id,
      },
    );
    if (error) throw error;
    revalidatePath(pathFor(input.campaignId));
    return { ok: true as const, direction };
  } catch (error) {
    logServerError({ label: "[creative-ideation] propose Strategy update failed", error, metadata: input });
    return { ok: false as const, message: safeMessage(error, "We couldn’t save this Strategy update. Try again.") };
  }
}
