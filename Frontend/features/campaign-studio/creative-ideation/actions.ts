"use server";

import { revalidatePath } from "next/cache";

import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
import {
  approvedDirectionColumns,
  directionFromSchemaRow,
  isApprovedDirectionSchemaUnavailable,
  legacyDirectionColumns,
  type DirectionSchemaRow,
} from "@/features/campaign-studio/creative-ideation/direction-schema-compat";
import { addUserCreativeDirectionAction } from "@/features/campaign-studio/creative-ideation/direction-actions";
import {
  getConfiguredCreativeAgentRuleVectorStoreId,
  runCreativeBrainstormer,
  runCreativeEvaluator,
  type CreativeAgentRuleContext,
} from "@/features/campaign-studio/creative-ideation/agents";
import {
  getCreativeIdeationWorkspaceAfterEditableGate,
  requireEditableCreativeBrief,
} from "@/features/campaign-studio/creative-ideation/services";
import {
  creativeBriefSectionLabel,
  creativeFoundationSectionDefinitions,
  isCreativeFoundationSectionKey,
  type CreativeAutosaveInput,
  type CreativeAutosaveResult,
  type CreativeBriefSectionKey,
  type CreativeFoundationSectionKey,
  type CreativeSource,
} from "@/features/campaign-studio/creative-ideation/types";
import { isDomainError } from "@/lib/errors";
import { logServerError } from "@/lib/logging/server";
import { checkRequestRateLimit, RATE_LIMITED_MESSAGE } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveUserFacingLanguage } from "@/lib/ai/user-facing-language";
import { isUuid } from "@/lib/utils";
import { creativeSectionAnswer } from "@/features/campaign-studio/creative-ideation/section-response-policy";
import {
  loadValidatedCampaignSources,
} from "@/features/campaign-studio/campaign-source-evidence";
import {
  validateEvaluationEvidence,
  type NormalizedCreativeEvaluation,
} from "@/features/campaign-studio/creative-ideation/evaluation-evidence";

const pathFor = (campaignId: string) =>
  `/campaign-studio/${campaignId}/creative-ideation`;

function safeMessage(error: unknown, fallback: string) {
  if (isDomainError(error)) return error.message;
  return fallback;
}

type CreativeAgentProvenance = {
  provider: string;
  model: string;
  promptId: string | null;
  promptVersion: string;
  promptHash: string;
  ruleVersion: string;
  ruleContentHash: string;
  ruleVectorStoreId: string | null;
};

async function creativeDirectionContentHash(
  direction: { title: string | null; content: string } | null,
) {
  if (!direction) return null;
  const { data, error } = await createAdminClient().rpc(
    "campaign_creative_direction_content_hash",
    {
      p_title: direction.title,
      p_content: direction.content,
    },
  );
  if (error || typeof data !== "string") {
    throw error ?? new Error("Creative Direction input hash was not returned.");
  }
  return data;
}

export async function currentCreativeFoundationRuleContext(): Promise<CreativeAgentRuleContext> {
  const { data, error } = await createAdminClient()
    .from("campaign_creative_foundation_rule_versions")
    .select("version, content, content_hash")
    .eq("is_current", true)
    .maybeSingle();
  if (error) throw error;
  const rule = data as {
    version?: unknown;
    content?: unknown;
    content_hash?: unknown;
  } | null;
  if (
    typeof rule?.version !== "string" ||
    typeof rule.content !== "string" ||
    typeof rule.content_hash !== "string"
  ) {
    throw new Error("A versioned Approved Strategy rule context is required.");
  }
  return {
    version: rule.version,
    content: rule.content,
    contentHash: rule.content_hash,
  };
}

type ReadyFoundationSnapshotInput = {
  id: string;
  hash: string;
  content: string;
  directionIdsBySection: Map<CreativeFoundationSectionKey, string>;
};

async function currentReadyFoundationSnapshot(input: {
  campaignId: string;
  creativeBriefId: string;
  brainBuildId: string | null;
}): Promise<ReadyFoundationSnapshotInput | null> {
  if (!input.brainBuildId) return null;
  const admin = createAdminClient();
  const { data: snapshotData, error: snapshotError } = await admin
    .from("campaign_creative_foundation_snapshots")
    .select("id, snapshot_hash")
    .eq("campaign_pilot_id", input.campaignId)
    .eq("creative_brief_id", input.creativeBriefId)
    .eq("brain_build_id", input.brainBuildId)
    .eq("status", "READY")
    .maybeSingle();
  if (snapshotError) throw snapshotError;
  const snapshot = snapshotData as {
    id?: unknown;
    snapshot_hash?: unknown;
  } | null;
  if (
    typeof snapshot?.id !== "string" ||
    typeof snapshot.snapshot_hash !== "string"
  ) {
    return null;
  }

  const { data: itemData, error: itemError } = await admin
    .from("campaign_creative_foundation_snapshot_items")
    .select("section_key, direction_id, title_snapshot, content_snapshot")
    .eq("foundation_snapshot_id", snapshot.id);
  if (itemError) throw itemError;
  const items = (itemData ?? []) as Array<{
    section_key: CreativeFoundationSectionKey;
    direction_id: string;
    title_snapshot: string | null;
    content_snapshot: string;
  }>;
  const itemBySection = new Map(items.map((item) => [item.section_key, item]));
  if (
    items.length !== creativeFoundationSectionDefinitions.length ||
    creativeFoundationSectionDefinitions.some(({ key }) => !itemBySection.has(key))
  ) {
    throw new Error("The current Approved Strategy is incomplete.");
  }
  return {
    id: snapshot.id,
    hash: snapshot.snapshot_hash,
    directionIdsBySection: new Map(
      items.map((item) => [item.section_key, item.direction_id]),
    ),
    content: creativeFoundationSectionDefinitions
      .map(({ key, label }) => {
        const item = itemBySection.get(key)!;
        const title = item.title_snapshot?.trim();
        return `${label}${title ? ` — ${title}` : ""}:\n${item.content_snapshot}`;
      })
      .join("\n\n"),
  };
}

async function findReflectionDirection(input: {
  creativeBriefId: string;
  sectionKey: CreativeFoundationSectionKey;
  directionId?: string;
  content?: string;
}) {
  const admin = createAdminClient();
  const runQuery = (columns: string) => {
    const query = admin
      .from("campaign_creative_directions")
      .select(columns)
      .eq("creative_brief_id", input.creativeBriefId)
      .eq("section_key", input.sectionKey);
    if (input.directionId) {
      return query.eq("id", input.directionId).maybeSingle();
    }
    return query
      .eq("origin", "USER")
      .eq("content", input.content ?? "")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
  };

  let result = await runQuery(approvedDirectionColumns);
  if (result.error && isApprovedDirectionSchemaUnavailable(result.error)) {
    result = await runQuery(legacyDirectionColumns);
  }
  if (result.error) throw result.error;
  return result.data
    ? directionFromSchemaRow(result.data as unknown as DirectionSchemaRow)
    : null;
}

async function resolveReflectionDirection(input: {
  campaignId: string;
  creativeBriefId: string;
  sectionKey: CreativeFoundationSectionKey;
  directionId: string | null;
  content: string;
}) {
  if (input.directionId) {
    const direction = await findReflectionDirection({
      creativeBriefId: input.creativeBriefId,
      sectionKey: input.sectionKey,
      directionId: input.directionId,
    });
    if (direction && direction.content.trim() === input.content) {
      return direction;
    }
  }

  const existingDirection = await findReflectionDirection({
    creativeBriefId: input.creativeBriefId,
    sectionKey: input.sectionKey,
    content: input.content,
  });
  if (existingDirection) return existingDirection;

  const result = await addUserCreativeDirectionAction({
    campaignId: input.campaignId,
    sectionKey: input.sectionKey,
    content: input.content,
  });
  if (!result.ok) throw new Error(result.message);
  return result.direction;
}

export async function persistCompletedCreativeAgentRun(input: {
  campaignId: string;
  creativeBriefId: string;
  brainBuildId: string | null;
  campaignVectorStoreId: string | null;
  agentKind: "BRAINSTORMER" | "EVALUATOR";
  sectionKey: CreativeBriefSectionKey | null;
  targetDirectionId?: string | null;
  inputDirectionContentHash?: string | null;
  targetFoundationSnapshotId?: string | null;
  inputFoundationSnapshotHash?: string | null;
  targetFoundationCandidateId?: string | null;
  inputFoundationCandidateHash?: string | null;
  previousResponseId?: string | null;
  evidenceStatus?: "SUFFICIENT" | "INSUFFICIENT" | null;
  evidenceRefs: CreativeSource[];
  responseId: string;
  provenance: CreativeAgentProvenance;
  requestedBy: string;
  outputLanguage?: {
    locale: string;
    textDirection: "ltr" | "rtl";
    source: string;
  };
}) {
  if (!input.brainBuildId || !input.campaignVectorStoreId) return null;
  const completedAt = new Date().toISOString();
  const { data, error } = await createAdminClient()
    .from("campaign_creative_agent_runs")
    .insert({
      campaign_pilot_id: input.campaignId,
      creative_brief_id: input.creativeBriefId,
      brain_build_id: input.brainBuildId,
      agent_kind: input.agentKind,
      section_key: input.sectionKey,
      target_direction_id: input.targetDirectionId ?? null,
      input_direction_content_hash: input.inputDirectionContentHash ?? null,
      target_foundation_snapshot_id: input.targetFoundationSnapshotId ?? null,
      input_foundation_snapshot_hash: input.inputFoundationSnapshotHash ?? null,
      target_foundation_candidate_id: input.targetFoundationCandidateId ?? null,
      input_foundation_candidate_hash: input.inputFoundationCandidateHash ?? null,
      previous_response_id: input.previousResponseId ?? null,
      evidence_status: input.evidenceStatus ?? null,
      evidence_refs: input.evidenceRefs,
      provider: input.provenance.provider,
      model: input.provenance.model,
      prompt_id: input.provenance.promptId,
      prompt_version: input.provenance.promptVersion,
      prompt_content_hash: input.provenance.promptHash,
      output_locale: input.outputLanguage?.locale ?? null,
      text_direction: input.outputLanguage?.textDirection ?? null,
      locale_source: input.outputLanguage?.source ?? null,
      rule_version: input.provenance.ruleVersion,
      rule_content_hash: input.provenance.ruleContentHash,
      campaign_vector_store_id: input.campaignVectorStoreId,
      rule_vector_store_id: input.provenance.ruleVectorStoreId,
      openai_response_id: input.responseId,
      status: "COMPLETED",
      requested_by: input.requestedBy,
      completed_at: completedAt,
    })
    .select("id")
    .single();
  if (error) throw error;
  return String(data.id);
}

export async function autosaveCreativeBriefSectionsAction(
  input: CreativeAutosaveInput,
): Promise<CreativeAutosaveResult> {
  if (!isUuid(input.campaignId) || !Array.isArray(input.sections)) {
    return { ok: false, message: "Creative Brief changes could not be verified." };
  }
  const unique = new Map<CreativeBriefSectionKey, string>();
  for (const section of input.sections) {
    if (!isCreativeFoundationSectionKey(section.sectionKey) || typeof section.content !== "string") {
      return { ok: false, message: "Creative Brief changes could not be verified." };
    }
    unique.set(section.sectionKey, section.content.slice(0, 20_000));
  }
  try {
    await requireCampaignStudioPilotUser(pathFor(input.campaignId));
    const editableBrief = await requireEditableCreativeBrief(input.campaignId);
    const now = new Date().toISOString();
    const sectionSortOrderByKey = new Map(
      creativeFoundationSectionDefinitions.map((section, index) => [
        section.key,
        index + 1,
      ]),
    );
    const rows = Array.from(unique, ([sectionKey, content]) => {
      const sortOrder = sectionSortOrderByKey.get(sectionKey);
      if (!sortOrder) throw new Error("Creative Brief section could not be prepared for saving.");
      return {
        creative_brief_id: editableBrief.brief.id,
        section_key: sectionKey,
        content,
        sort_order: sortOrder,
        updated_at: now,
      };
    });
    const { error } = await createAdminClient()
      .from("campaign_creative_brief_sections")
      .upsert(rows, { onConflict: "creative_brief_id,section_key" });
    if (error) throw error;
    return {
      ok: true,
      sections: rows.map((row) => ({ sectionKey: row.section_key, content: row.content })),
    };
  } catch (error) {
    logServerError({ label: "[creative-ideation] autosave failed", error, metadata: { campaignId: input.campaignId } });
    return { ok: false, message: safeMessage(error, "The Creative Brief could not be saved.") };
  }
}

async function getOrCreateThread(
  briefId: string,
  sectionKey: CreativeBriefSectionKey | null,
  agentKind: "BRAINSTORMER" | "EVALUATOR",
  brainBuildId: string | null,
  campaignVectorStoreId: string | null,
  ruleContext: CreativeAgentRuleContext,
  ruleVectorStoreId: string | null,
) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("campaign_creative_threads")
    .upsert(
      { creative_brief_id: briefId, section_key: sectionKey, agent_kind: agentKind },
      { onConflict: "creative_brief_id,agent_kind,section_key" },
    )
    .select("id, openai_previous_response_id")
    .single();
  if (error) throw error;
  const thread = data as {
    id: string;
    openai_previous_response_id: string | null;
  };
  if (!thread.openai_previous_response_id) return thread;

  const { data: messageData, error: messageError } = await admin
    .from("campaign_creative_messages")
    .select("agent_run_id")
    .eq("thread_id", thread.id)
    .eq("role", "ASSISTANT")
    .is("archived_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (messageError) throw messageError;
  const agentRunId = (messageData as { agent_run_id: string | null } | null)
    ?.agent_run_id;
  const { data: runData, error: runError } = agentRunId
    ? await admin
        .from("campaign_creative_agent_runs")
        .select("brain_build_id, campaign_vector_store_id, rule_version, rule_content_hash, rule_vector_store_id")
        .eq("id", agentRunId)
        .maybeSingle()
    : { data: null, error: null };
  if (runError) throw runError;
  const previousBrainBuildId = (
    runData as {
      brain_build_id: string;
      campaign_vector_store_id: string;
      rule_version: string;
      rule_content_hash: string;
      rule_vector_store_id: string | null;
    } | null
  )?.brain_build_id;
  const previousCampaignVectorStoreId = (
    runData as { campaign_vector_store_id: string } | null
  )?.campaign_vector_store_id;
  const previousRuleVersion = (
    runData as { rule_version: string } | null
  )?.rule_version;
  const previousRuleContentHash = (
    runData as { rule_content_hash: string } | null
  )?.rule_content_hash;
  const previousRuleVectorStoreId = (
    runData as { rule_vector_store_id: string | null } | null
  )?.rule_vector_store_id;
  if (
    brainBuildId &&
    previousBrainBuildId === brainBuildId &&
    previousCampaignVectorStoreId === campaignVectorStoreId &&
    previousRuleVersion === ruleContext.version &&
    previousRuleContentHash === ruleContext.contentHash &&
    previousRuleVectorStoreId === ruleVectorStoreId
  ) {
    return thread;
  }

  const { error: resetError } = await admin
    .from("campaign_creative_threads")
    .update({
      openai_previous_response_id: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", thread.id);
  if (resetError) throw resetError;
  return { ...thread, openai_previous_response_id: null };
}

export async function brainstormCreativeSectionAction(input: {
  campaignId: string;
  sectionKey: CreativeBriefSectionKey;
  request: string;
  directionId?: string | null;
}) {
  if (
    !isUuid(input.campaignId) ||
    !isCreativeFoundationSectionKey(input.sectionKey) ||
    (input.directionId !== undefined &&
      input.directionId !== null &&
      !isUuid(input.directionId))
  ) {
    return { ok: false as const, message: "Brainstorm request could not be verified." };
  }
  const request = input.request.trim().slice(0, 4_000);
  if (!request) return { ok: false as const, message: "Tell the Brainstormer what you want to explore." };
  try {
    const { profile } = await requireCampaignStudioPilotUser(pathFor(input.campaignId));
    const rate = await checkRequestRateLimit({ bucket: "agent.run", identifiers: [profile.id, input.campaignId, input.sectionKey], limit: 30, windowSeconds: 60 * 60 });
    if (!rate.allowed) return { ok: false as const, message: RATE_LIMITED_MESSAGE };
    await requireEditableCreativeBrief(input.campaignId);
    const workspace = await getCreativeIdeationWorkspaceAfterEditableGate(
      input.campaignId,
    );
    const ruleContext = await currentCreativeFoundationRuleContext();
    const ruleVectorStoreId =
      getConfiguredCreativeAgentRuleVectorStoreId("BRAINSTORMER");
    const thread = await getOrCreateThread(
      workspace.brief.id,
      input.sectionKey,
      "BRAINSTORMER",
      workspace.knowledgeSet.brainBuildId,
      workspace.knowledgeSet.vectorStoreId,
      ruleContext,
      ruleVectorStoreId,
    );
    const workingDirection = input.directionId
      ? (workspace.directionsBySection[input.sectionKey] ?? []).find(
          (direction) => direction.id === input.directionId,
        ) ?? null
      : workspace.approvedDirectionsBySection[input.sectionKey] ?? null;
    const inputDirectionContentHash =
      await creativeDirectionContentHash(workingDirection);
    const current =
      workingDirection?.content ??
      workspace.sections.find((section) => section.key === input.sectionKey)
        ?.content ??
      "";
    const outputLanguage = resolveUserFacingLanguage({
      currentRequest: request,
      conversationText: current,
      campaignLanguageCode: workspace.brief.languageCode,
    });
    const result = await runCreativeBrainstormer({
      campaignId: input.campaignId,
      campaignName: workspace.campaign.name,
      brandName: workspace.brand.name,
      languageCode: outputLanguage.languageCode,
      sectionKey: input.sectionKey,
      currentText: current,
      // Section agents are deliberately isolated. Cross-section coherence is
      // evaluated only by the immutable whole-Strategy evaluator.
      draftContext: "",
      userRequest: request,
      campaignVectorStoreId: workspace.knowledgeSet.vectorStoreId,
      ruleContext,
      previousResponseId: thread.openai_previous_response_id,
    });
    const campaignSources = await loadValidatedCampaignSources({
      campaignId: input.campaignId,
      brainBuildId: workspace.knowledgeSet.brainBuildId,
      knowledgeSetId: workspace.knowledgeSet.id,
      brainSnapshotOnly: true,
      sources: result.sources,
    });
    const suggestion = creativeSectionAnswer(result.suggestion);
    if (!suggestion) throw new Error("The generated Direction was empty.");
    if (
      outputLanguage.source === "CURRENT_REQUEST" &&
      workspace.brief.languageCode !== outputLanguage.languageCode
    ) {
      const languageUpdate = await createAdminClient()
        .from("campaign_creative_briefs")
        .update({
          language_code: outputLanguage.languageCode,
          updated_at: new Date().toISOString(),
        })
        .eq("id", workspace.brief.id);
      if (languageUpdate.error) throw languageUpdate.error;
    }
    const evidenceStatus =
      result.evidence_status === "SUFFICIENT" && campaignSources.length > 0
        ? "SUFFICIENT"
        : "INSUFFICIENT";
    const agentRunId = await persistCompletedCreativeAgentRun({
      campaignId: input.campaignId,
      creativeBriefId: workspace.brief.id,
      brainBuildId: workspace.knowledgeSet.brainBuildId,
      campaignVectorStoreId: workspace.knowledgeSet.vectorStoreId,
      agentKind: "BRAINSTORMER",
      sectionKey: input.sectionKey,
      targetDirectionId: workingDirection?.id ?? null,
      inputDirectionContentHash,
      previousResponseId: thread.openai_previous_response_id,
      evidenceStatus,
      evidenceRefs: campaignSources,
      responseId: result.responseId,
      provenance: result.provenance,
      requestedBy: profile.id,
      outputLanguage: result.outputLanguage,
    });
    const admin = createAdminClient();
    const { data: persistedMessages, error: messageError } = await admin
      .from("campaign_creative_messages")
      .insert([
        { thread_id: thread.id, role: "USER", content: request, sources: [] },
        {
          thread_id: thread.id,
          role: "ASSISTANT",
          content: suggestion,
          sources: campaignSources,
          agent_run_id: agentRunId,
        },
      ])
      .select("id, role, content, sources, created_at");
    if (messageError) throw messageError;
    const assistantMessage = (persistedMessages ?? []).find(
      (message) => message.role === "ASSISTANT",
    );
    if (!assistantMessage) throw new Error("The generated response was not persisted.");
    const { error: threadError } = await admin
      .from("campaign_creative_threads")
      .update({ openai_previous_response_id: result.responseId, updated_at: new Date().toISOString() })
      .eq("id", thread.id);
    if (threadError) throw threadError;
    revalidatePath(pathFor(input.campaignId));
    return {
      ok: true as const,
      suggestion,
      evidenceStatus,
      sources: campaignSources,
      assistantMessageId: String(assistantMessage.id),
      assistantMessageCreatedAt: String(assistantMessage.created_at),
    };
  } catch (error) {
    logServerError({ label: "[creative-ideation] brainstorm failed", error, metadata: { campaignId: input.campaignId, sectionKey: input.sectionKey } });
    return { ok: false as const, message: safeMessage(error, "The Brainstormer could not complete this request.") };
  }
}

export async function evaluateCreativeBriefAction(input: {
  campaignId: string;
  sectionKey: CreativeBriefSectionKey | null;
  directionId?: string | null;
  directionContent?: string;
}) {
  if (
    !isUuid(input.campaignId) ||
    (input.sectionKey !== null &&
      !isCreativeFoundationSectionKey(input.sectionKey)) ||
    (input.directionId !== undefined &&
      input.directionId !== null &&
      !isUuid(input.directionId)) ||
    (input.directionContent !== undefined &&
      typeof input.directionContent !== "string")
  ) {
    return { ok: false as const, message: "Campaign Brain request could not be verified." };
  }
  if (input.sectionKey === null) {
    return {
      ok: false as const,
      message:
        "Whole-Strategy evaluation now requires an immutable six-section Candidate. Run Final Coherence Review instead.",
    };
  }
  const directionContent = input.directionContent?.trim().slice(0, 20_000);
  try {
    const { profile } = await requireCampaignStudioPilotUser(pathFor(input.campaignId));
    const rate = await checkRequestRateLimit({ bucket: "agent.run", identifiers: [profile.id, input.campaignId, input.sectionKey ?? "full"], limit: 20, windowSeconds: 60 * 60 });
    if (!rate.allowed) return { ok: false as const, message: RATE_LIMITED_MESSAGE };
    await requireEditableCreativeBrief(input.campaignId);
    const workspace = await getCreativeIdeationWorkspaceAfterEditableGate(
      input.campaignId,
    );
    const ruleContext = await currentCreativeFoundationRuleContext();
    const approvedDirection = input.sectionKey
      ? workspace.approvedDirectionsBySection[input.sectionKey]
      : null;
    const targetDirection = input.sectionKey && directionContent
      ? await resolveReflectionDirection({
          campaignId: input.campaignId,
          creativeBriefId: workspace.brief.id,
          sectionKey: input.sectionKey,
          directionId: input.directionId ?? approvedDirection?.id ?? null,
          content: directionContent,
        })
      : approvedDirection;
    if (input.sectionKey && !targetDirection) {
      return {
        ok: false as const,
        message: "Write or paste a Creative Direction to reflect on.",
      };
    }
    const inputDirectionContentHash = await creativeDirectionContentHash(
      targetDirection ?? null,
    );
    const foundationSnapshot = input.sectionKey
      ? null
      : await currentReadyFoundationSnapshot({
          campaignId: input.campaignId,
          creativeBriefId: workspace.brief.id,
          brainBuildId: workspace.knowledgeSet.brainBuildId,
        });
    if (!input.sectionKey && !foundationSnapshot) {
      return {
        ok: false as const,
        message: "Approve the current Strategy before asking the Campaign Brain about all Sections.",
      };
    }
    const current = input.sectionKey
      ? targetDirection?.content ?? ""
      : foundationSnapshot!.content;
    const result = await runCreativeEvaluator({
      campaignId: input.campaignId,
      campaignName: workspace.campaign.name,
      brandName: workspace.brand.name,
      languageCode: workspace.brief.languageCode,
      sectionKey: input.sectionKey,
      currentText: current,
      draftContext: "",
      userRequest: input.sectionKey
        ? `Compare ${creativeBriefSectionLabel(input.sectionKey)} with all Campaign Knowledge.`
        : "Compare every Strategy Section with Campaign Knowledge for support and omissions.",
      campaignVectorStoreId: workspace.knowledgeSet.vectorStoreId,
      ruleContext,
    });
    const campaignSources = await loadValidatedCampaignSources({
      campaignId: input.campaignId,
      brainBuildId: workspace.knowledgeSet.brainBuildId,
      knowledgeSetId: workspace.knowledgeSet.id,
      brainSnapshotOnly: true,
      sources: result.sources,
    });
    const rawEvaluations: NormalizedCreativeEvaluation[] = "evaluations" in result
      ? result.evaluations.map((evaluation) => ({
          sectionKey: evaluation.section_key,
          status: evaluation.status,
          explanation: evaluation.explanation,
          violatedCriteria: evaluation.violated_criteria,
          evidenceSource: evaluation.evidence_source,
          confidence: evaluation.confidence,
        }))
      : [{
          sectionKey: input.sectionKey,
          status: result.status,
          explanation: result.explanation,
          violatedCriteria: result.violated_criteria,
          evidenceSource: result.evidence_source,
          confidence: result.confidence,
        }];
    if (!input.sectionKey) {
      const evaluatedSectionKeys = new Set(
        rawEvaluations.map((evaluation) => evaluation.sectionKey),
      );
      if (
        rawEvaluations.length !== creativeFoundationSectionDefinitions.length ||
        creativeFoundationSectionDefinitions.some(
          ({ key }) => !evaluatedSectionKeys.has(key),
        )
      ) {
        throw new Error(
          "The Campaign Brain did not return every active Strategy Section.",
        );
      }
    }
    const evaluations = rawEvaluations.map((evaluation) =>
      validateEvaluationEvidence(evaluation, campaignSources),
    );
    const agentRunId = await persistCompletedCreativeAgentRun({
      campaignId: input.campaignId,
      creativeBriefId: workspace.brief.id,
      brainBuildId: workspace.knowledgeSet.brainBuildId,
      campaignVectorStoreId: workspace.knowledgeSet.vectorStoreId,
      agentKind: "EVALUATOR",
      sectionKey: input.sectionKey,
      targetDirectionId: targetDirection?.id ?? null,
      inputDirectionContentHash,
      targetFoundationSnapshotId: foundationSnapshot?.id ?? null,
      inputFoundationSnapshotHash: foundationSnapshot?.hash ?? null,
      evidenceStatus: null,
      evidenceRefs: campaignSources,
      responseId: result.responseId,
      provenance: result.provenance,
      requestedBy: profile.id,
      outputLanguage: result.outputLanguage,
    });
    const { data, error } = await createAdminClient()
      .from("campaign_creative_evaluations")
      .insert(evaluations.map((evaluation) => ({
        creative_brief_id: workspace.brief.id,
        agent_run_id: agentRunId,
        creative_direction_id: evaluation.sectionKey
          ? input.sectionKey
            ? targetDirection?.id ?? null
            : foundationSnapshot?.directionIdsBySection.get(
                evaluation.sectionKey,
              ) ?? null
          : null,
        section_key: evaluation.sectionKey,
        status: evaluation.status,
        explanation: evaluation.explanation,
        violated_criteria: evaluation.violatedCriteria,
        evidence_source: evaluation.evidenceSource,
        confidence: evaluation.confidence,
        sources: campaignSources,
        created_by: profile.id,
      })))
      .select("id, section_key");
    if (error) throw error;
    revalidatePath(pathFor(input.campaignId));
    return {
      ok: true as const,
      evaluations: evaluations.map((evaluation) => ({
        id: String(((data ?? []) as Array<{ id: string; section_key: string | null }>).find((row) => row.section_key === evaluation.sectionKey)?.id),
        creativeDirectionId: evaluation.sectionKey
          ? input.sectionKey
            ? targetDirection?.id ?? null
            : foundationSnapshot?.directionIdsBySection.get(
                evaluation.sectionKey,
              ) ?? null
          : null,
        ...evaluation,
        sources: campaignSources,
        resolvedAt: null,
      })),
      direction: targetDirection ?? null,
    };
  } catch (error) {
    logServerError({ label: "[creative-ideation] evaluation failed", error, metadata: { campaignId: input.campaignId, sectionKey: input.sectionKey } });
    return { ok: false as const, message: safeMessage(error, "The Campaign Brain could not complete this request.") };
  }
}

