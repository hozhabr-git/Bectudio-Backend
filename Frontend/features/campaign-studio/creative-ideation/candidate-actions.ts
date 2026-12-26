"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";

import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
import {
  syncApprovedCampaignKnowledge,
} from "@/features/campaign-studio/approved-knowledge-sync";
import { processPendingCampaignKnowledgeCleanup } from "@/features/campaign-studio/campaign-knowledge-cleanup-worker";
import {
  currentCreativeFoundationRuleContext,
  persistCompletedCreativeAgentRun,
} from "@/features/campaign-studio/creative-ideation/actions";
import {
  validateEvaluationEvidence,
  type NormalizedCreativeEvaluation,
} from "@/features/campaign-studio/creative-ideation/evaluation-evidence";
import { runCreativeEvaluator } from "@/features/campaign-studio/creative-ideation/agents";
import { createCreativeStrategyDocx } from "@/features/campaign-studio/creative-ideation/docx";
import { getCreativeIdeationWorkspace } from "@/features/campaign-studio/creative-ideation/services";
import {
  creativeFoundationSectionDefinitions,
  isExactCreativeFoundationSectionSet,
  type CreativeFoundationSectionKey,
} from "@/features/campaign-studio/creative-ideation/types";
import { loadValidatedCampaignSources } from "@/features/campaign-studio/campaign-source-evidence";
import { isDomainError } from "@/lib/errors";
import { logServerError } from "@/lib/logging/server";
import { checkRequestRateLimit, RATE_LIMITED_MESSAGE } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/utils";

const pathFor = (campaignId: string) =>
  `/campaign-studio/${campaignId}/creative-ideation`;

type CandidateStatus =
  | "PENDING_EVALUATION"
  | "EVALUATED"
  | "PUBLICATION_PENDING"
  | "PUBLISHED"
  | "STALE";

type CandidateRow = {
  id: string;
  campaign_pilot_id: string;
  creative_brief_id: string;
  candidate_hash: string;
  knowledge_content_hash: string;
  brain_build_id: string;
  campaign_vector_store_id: string;
  rule_version: string;
  rule_content_hash: string;
  status: CandidateStatus;
  change_set_id: string | null;
};

type CandidateItemRow = {
  section_key: CreativeFoundationSectionKey;
  direction_id: string;
  title_snapshot: string | null;
  content_snapshot: string;
  content_hash: string;
};

type CandidateScope = {
  candidate: CandidateRow;
  items: CandidateItemRow[];
  content: string;
};

type CandidateRpcRow = {
  candidate_id: string;
  candidate_hash: string;
  knowledge_content_hash: string;
  reused_existing_candidate: boolean;
};

function safeMessage(error: unknown, fallback: string) {
  if (isDomainError(error)) return error.message;
  if (error instanceof Error && error.message.trim()) return error.message;
  return fallback;
}

function safeFileBase(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "campaign";
}

function candidateContent(items: CandidateItemRow[]) {
  const itemBySection = new Map(items.map((item) => [item.section_key, item]));
  if (
    items.length !== creativeFoundationSectionDefinitions.length ||
    !isExactCreativeFoundationSectionSet(items.map((item) => item.section_key))
  ) {
    throw new Error("The Strategy Candidate does not contain all six Sections.");
  }
  return creativeFoundationSectionDefinitions
    .map(({ key, label }) => {
      const item = itemBySection.get(key)!;
      const title = item.title_snapshot?.trim();
      return `${label}${title ? ` — ${title}` : ""}:\n${item.content_snapshot.trim()}`;
    })
    .join("\n\n");
}

async function loadCandidateScope(input: {
  campaignId: string;
  candidateId: string;
}): Promise<CandidateScope> {
  const admin = createAdminClient();
  const { data: candidateData, error: candidateError } = await admin
    .from("campaign_creative_foundation_candidates")
    .select(
      "id,campaign_pilot_id,creative_brief_id,candidate_hash,knowledge_content_hash,brain_build_id,campaign_vector_store_id,rule_version,rule_content_hash,status,change_set_id",
    )
    .eq("id", input.candidateId)
    .eq("campaign_pilot_id", input.campaignId)
    .maybeSingle();
  if (candidateError) throw candidateError;
  if (!candidateData) throw new Error("The Strategy Candidate was not found.");
  const candidate = candidateData as CandidateRow;
  const { data: itemData, error: itemError } = await admin
    .from("campaign_creative_foundation_candidate_items")
    .select(
      "section_key,direction_id,title_snapshot,content_snapshot,content_hash",
    )
    .eq("candidate_id", candidate.id);
  if (itemError) throw itemError;
  const items = (itemData ?? []) as CandidateItemRow[];
  const content = candidateContent(items);
  const contentHash = createHash("sha256").update(content, "utf8").digest("hex");
  if (contentHash !== candidate.knowledge_content_hash) {
    throw new Error("The Strategy Candidate knowledge hash is invalid.");
  }
  return { candidate, items, content };
}

async function ensureCurrentDirectionReadiness(input: {
  campaignId: string;
  actorId: string;
}) {
  const workspace = await getCreativeIdeationWorkspace(input.campaignId);
  if (!workspace?.gate.unlocked || !workspace.knowledgeSet.brainBuildId) {
    throw new Error("An applicable READY Campaign Brain is required.");
  }
  const admin = createAdminClient();
  for (const { key } of creativeFoundationSectionDefinitions) {
    const direction = workspace.approvedDirectionsBySection[key];
    if (!direction) {
      throw new Error("Approve one Direction in every Creative Strategy Section first.");
    }
    const { error } = await admin.rpc(
      "mark_campaign_creative_direction_ready_atomic",
      {
        p_campaign_pilot_id: input.campaignId,
        p_creative_brief_id: workspace.brief.id,
        p_section_key: key,
        p_direction_id: direction.id,
        p_ready_by: input.actorId,
      },
    );
    if (error) throw error;
  }
  const { data: openChangeSet, error: changeSetError } = workspace
    .foundationReadiness.currentSnapshot
    ? await admin
        .from("campaign_creative_strategy_change_sets")
        .select("id")
        .eq("creative_brief_id", workspace.brief.id)
        .eq("state", "OPEN")
        .maybeSingle()
    : { data: null, error: null };
  if (changeSetError) throw changeSetError;
  if (
    workspace.foundationReadiness.currentSnapshot &&
    workspace.foundationReadiness.pendingChanges.length > 0 &&
    !openChangeSet?.id
  ) {
    throw new Error("The open Strategy Change Set could not be verified.");
  }
  return {
    workspace,
    changeSetId: openChangeSet?.id ? String(openChangeSet.id) : null,
  };
}

export async function prepareCreativeFoundationCandidateAction(input: {
  campaignId: string;
}) {
  if (!isUuid(input.campaignId)) {
    return { ok: false as const, message: "Strategy Candidate could not be verified." };
  }
  try {
    const { profile } = await requireCampaignStudioPilotUser(pathFor(input.campaignId));
    const { workspace, changeSetId } = await ensureCurrentDirectionReadiness({
      campaignId: input.campaignId,
      actorId: profile.id,
    });
    const { data, error } = await createAdminClient()
      .rpc("materialize_campaign_creative_foundation_candidate_atomic", {
        p_campaign_pilot_id: input.campaignId,
        p_creative_brief_id: workspace.brief.id,
        p_change_set_id: changeSetId,
        p_created_by: profile.id,
      })
      .single();
    if (error || !data) throw error ?? new Error("Strategy Candidate was not returned.");
    const candidate = data as CandidateRpcRow;
    revalidatePath(pathFor(input.campaignId));
    return {
      ok: true as const,
      candidate: {
        id: candidate.candidate_id,
        hash: candidate.candidate_hash,
        knowledgeContentHash: candidate.knowledge_content_hash,
        reused: candidate.reused_existing_candidate,
      },
    };
  } catch (error) {
    logServerError({
      label: "[creative-ideation] prepare Candidate failed",
      error,
      metadata: { campaignId: input.campaignId },
    });
    return {
      ok: false as const,
      message: safeMessage(error, "We couldn't prepare the Strategy Candidate."),
    };
  }
}

export async function evaluateCreativeFoundationCandidateAction(input: {
  campaignId: string;
  candidateId: string;
}) {
  if (!isUuid(input.campaignId) || !isUuid(input.candidateId)) {
    return { ok: false as const, message: "Whole Strategy evaluation could not be verified." };
  }
  try {
    const { profile } = await requireCampaignStudioPilotUser(pathFor(input.campaignId));
    const rate = await checkRequestRateLimit({
      bucket: "agent.run",
      identifiers: [profile.id, input.campaignId, "whole-strategy"],
      limit: 10,
      windowSeconds: 60 * 60,
    });
    if (!rate.allowed) return { ok: false as const, message: RATE_LIMITED_MESSAGE };
    const workspace = await getCreativeIdeationWorkspace(input.campaignId);
    if (!workspace) throw new Error("Creative Strategy workspace was not found.");
    const scope = await loadCandidateScope(input);
    if (scope.candidate.creative_brief_id !== workspace.brief.id) {
      throw new Error("The Strategy Candidate belongs to another Creative Brief.");
    }
    if (scope.candidate.status !== "PENDING_EVALUATION") {
      throw new Error("Only a fresh Strategy Candidate can be evaluated.");
    }
    const ruleContext = await currentCreativeFoundationRuleContext();
    if (
      ruleContext.version !== scope.candidate.rule_version ||
      ruleContext.contentHash !== scope.candidate.rule_content_hash ||
      workspace.knowledgeSet.brainBuildId !== scope.candidate.brain_build_id ||
      workspace.knowledgeSet.vectorStoreId !== scope.candidate.campaign_vector_store_id
    ) {
      throw new Error("The Strategy Candidate dependencies changed before evaluation.");
    }
    const result = await runCreativeEvaluator({
      campaignId: input.campaignId,
      campaignName: workspace.campaign.name,
      brandName: workspace.brand.name,
      languageCode: workspace.brief.languageCode,
      sectionKey: null,
      currentText: scope.content,
      draftContext: "",
      userRequest:
        "Evaluate this exact immutable six-section Strategy Candidate as one coherent system. Do not rewrite or approve it.",
      campaignVectorStoreId: scope.candidate.campaign_vector_store_id,
      ruleContext,
      previousResponseId: null,
    });
    if (!("evaluations" in result)) {
      throw new Error("Whole Strategy Evaluator returned a Section-only response.");
    }
    const campaignSources = await loadValidatedCampaignSources({
      campaignId: input.campaignId,
      brainBuildId: scope.candidate.brain_build_id,
      knowledgeSetId: workspace.knowledgeSet.id,
      brainSnapshotOnly: true,
      sources: result.sources,
    });
    const evaluations = result.evaluations.map(
      (evaluation): NormalizedCreativeEvaluation =>
        validateEvaluationEvidence(
          {
            sectionKey: evaluation.section_key,
            status: evaluation.status,
            explanation: evaluation.explanation,
            violatedCriteria: evaluation.violated_criteria,
            evidenceSource: evaluation.evidence_source,
            confidence: evaluation.confidence,
          },
          campaignSources,
        ),
    );
    if (
      evaluations.length !== creativeFoundationSectionDefinitions.length ||
      !isExactCreativeFoundationSectionSet(
        evaluations.flatMap((evaluation) =>
          evaluation.sectionKey ? [evaluation.sectionKey] : [],
        ),
      )
    ) {
      throw new Error("Whole Strategy evaluation did not return every Section exactly once.");
    }
    const criticalFailures = result.critical_failures
      .map((failure) => failure.trim())
      .filter(Boolean)
      .slice(0, 6);
    const verdict = evaluations.some(
      (evaluation) => evaluation.status === "INSUFFICIENT_EVIDENCE",
    )
      ? "INSUFFICIENT_EVIDENCE"
      : result.verdict === "REJECTED" && criticalFailures.length > 0
        ? "REJECTED"
        : evaluations.some((evaluation) => evaluation.status === "NEEDS_ATTENTION") ||
            criticalFailures.length > 0 ||
            result.verdict !== "APPROVED"
          ? "NEEDS_ATTENTION"
          : "APPROVED";
    const agentRunId = await persistCompletedCreativeAgentRun({
      campaignId: input.campaignId,
      creativeBriefId: workspace.brief.id,
      brainBuildId: scope.candidate.brain_build_id,
      campaignVectorStoreId: scope.candidate.campaign_vector_store_id,
      agentKind: "EVALUATOR",
      sectionKey: null,
      targetFoundationCandidateId: scope.candidate.id,
      inputFoundationCandidateHash: scope.candidate.candidate_hash,
      previousResponseId: null,
      evidenceStatus: null,
      evidenceRefs: campaignSources,
      responseId: result.responseId,
      provenance: result.provenance,
      requestedBy: profile.id,
      outputLanguage: result.outputLanguage,
    });
    if (!agentRunId) throw new Error("Whole Strategy Agent run was not persisted.");
    const itemBySection = new Map(
      scope.items.map((item) => [item.section_key, item]),
    );
    const admin = createAdminClient();
    const { error: evaluationError } = await admin
      .from("campaign_creative_evaluations")
      .insert(
        evaluations.map((evaluation) => ({
          creative_brief_id: workspace.brief.id,
          agent_run_id: agentRunId,
          creative_direction_id: evaluation.sectionKey
            ? itemBySection.get(evaluation.sectionKey)?.direction_id ?? null
            : null,
          section_key: evaluation.sectionKey,
          status: evaluation.status,
          explanation: evaluation.explanation,
          violated_criteria: evaluation.violatedCriteria,
          evidence_source: evaluation.evidenceSource,
          confidence: evaluation.confidence,
          sources: campaignSources,
          created_by: profile.id,
        })),
      );
    if (evaluationError) throw evaluationError;
    const structuredResult = {
      verdict,
      overall_score: result.overall_score,
      cross_section_findings: result.cross_section_findings,
      critical_failures: criticalFailures,
      recommended_human_decision: result.recommended_human_decision,
      evaluations: evaluations.map((evaluation) => ({
        section_key: evaluation.sectionKey,
        status: evaluation.status,
        explanation: evaluation.explanation,
        violated_criteria: evaluation.violatedCriteria,
        evidence_source: evaluation.evidenceSource,
        confidence: evaluation.confidence,
      })),
    };
    const { data: summaryId, error: summaryError } = await admin.rpc(
      "record_campaign_creative_candidate_evaluation_atomic",
      {
        p_candidate_id: scope.candidate.id,
        p_candidate_hash: scope.candidate.candidate_hash,
        p_agent_run_id: agentRunId,
        p_verdict: verdict,
        p_overall_score: result.overall_score,
        p_structured_result: structuredResult,
        p_prompt_hash: result.provenance.promptHash,
        p_evaluated_by: profile.id,
      },
    );
    if (summaryError || typeof summaryId !== "string") {
      throw summaryError ?? new Error("Whole Strategy evaluation summary was not returned.");
    }
    revalidatePath(pathFor(input.campaignId));
    return {
      ok: true as const,
      summary: {
        id: summaryId,
        candidateId: scope.candidate.id,
        candidateHash: scope.candidate.candidate_hash,
        verdict,
        overallScore: result.overall_score,
        crossSectionFindings: result.cross_section_findings,
        criticalFailures,
        recommendedHumanDecision: result.recommended_human_decision,
        evaluations,
        sources: campaignSources,
      },
    };
  } catch (error) {
    logServerError({
      label: "[creative-ideation] whole Candidate evaluation failed",
      error,
      metadata: { campaignId: input.campaignId, candidateId: input.candidateId },
    });
    return {
      ok: false as const,
      message: safeMessage(error, "Whole Strategy evaluation could not be completed."),
    };
  }
}

export async function publishCreativeFoundationCandidateAction(input: {
  campaignId: string;
  candidateId: string;
  riskAcceptance?: string;
}) {
  if (!isUuid(input.campaignId) || !isUuid(input.candidateId)) {
    return { ok: false as const, message: "Strategy publication could not be verified." };
  }
  let publicationId: string | null = null;
  try {
    const { profile } = await requireCampaignStudioPilotUser(pathFor(input.campaignId));
    const workspace = await getCreativeIdeationWorkspace(input.campaignId);
    if (!workspace) throw new Error("Creative Strategy workspace was not found.");
    const scope = await loadCandidateScope(input);
    const admin = createAdminClient();
    const { data: existingPublication, error: existingError } = await admin
      .from("campaign_creative_foundation_publications")
      .select("id,status")
      .eq("candidate_id", scope.candidate.id)
      .maybeSingle();
    if (existingError) throw existingError;
    if (existingPublication?.id) {
      publicationId = String(existingPublication.id);
    } else {
      const { data, error } = await admin.rpc(
        "confirm_campaign_creative_foundation_publication_atomic",
        {
          p_candidate_id: scope.candidate.id,
          p_candidate_hash: scope.candidate.candidate_hash,
          p_risk_acceptance: input.riskAcceptance?.trim() || null,
          p_idempotency_key: `creative-foundation:${scope.candidate.id}:${scope.candidate.candidate_hash}`,
          p_confirmed_by: profile.id,
        },
      );
      if (error || typeof data !== "string") {
        throw error ?? new Error("Strategy publication confirmation was not returned.");
      }
      publicationId = data;
    }
    const sections = creativeFoundationSectionDefinitions.map(({ key, label }) => {
      const item = scope.items.find((candidateItem) => candidateItem.section_key === key)!;
      return { label, title: item.title_snapshot, content: item.content_snapshot };
    });
    const bytes = await createCreativeStrategyDocx({
      campaignName: workspace.campaign.name,
      sections,
    });
    const knowledge = await syncApprovedCampaignKnowledge({
      campaignId: input.campaignId,
      stage: "CREATIVE_STRATEGY",
      artifactKey: "creative-strategy",
      artifactVersion: scope.candidate.id,
      approvedBy: profile.id,
      content: scope.content,
      artifact: {
        bytes,
        filename: `${safeFileBase(workspace.campaign.name)}-creative-strategy-${scope.candidate.id}.docx`,
        mimeType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      },
      supersedeExisting: false,
    });
    if (knowledge.status !== "READY" || !knowledge.id) {
      throw new Error("Approved Strategy knowledge did not become READY.");
    }
    if (knowledge.contentHash !== scope.candidate.knowledge_content_hash) {
      throw new Error("Approved Strategy knowledge does not match the evaluated Candidate.");
    }
    const { data: activatedData, error: activationError } = await admin
      .rpc("activate_campaign_creative_foundation_publication_atomic", {
        p_publication_id: publicationId,
        p_candidate_hash: scope.candidate.candidate_hash,
        p_knowledge_ledger_id: knowledge.id,
        p_activated_by: profile.id,
      })
      .single();
    if (activationError || !activatedData) {
      throw activationError ?? new Error("Strategy activation was not returned.");
    }
    let cleanupPending = true;
    try {
      const cleanup = await processPendingCampaignKnowledgeCleanup(publicationId);
      cleanupPending = cleanup.status !== "complete";
    } catch (cleanupError) {
      logServerError({
        label: "[creative-ideation] post-activation knowledge cleanup remains queued",
        error: cleanupError,
        metadata: { campaignId: input.campaignId, publicationId },
      });
    }
    const snapshot = activatedData as {
      foundation_snapshot_id: string;
      snapshot_version: number;
      snapshot_hash: string;
    };
    revalidatePath(pathFor(input.campaignId));
    return {
      ok: true as const,
      snapshot: {
        id: snapshot.foundation_snapshot_id,
        version: snapshot.snapshot_version,
        hash: snapshot.snapshot_hash,
      },
      cleanupPending,
    };
  } catch (error) {
    if (publicationId) {
      await createAdminClient()
        .from("campaign_creative_foundation_publications")
        .update({
          status: "FAILED_RETRYABLE",
          failure_code: "PUBLICATION_OR_PROVIDER_FAILURE",
          failure_details: "Strategy publication requires a safe retry.",
          updated_at: new Date().toISOString(),
        })
        .eq("id", publicationId)
        .neq("status", "ACTIVE");
    }
    logServerError({
      label: "[creative-ideation] Candidate publication failed",
      error,
      metadata: { campaignId: input.campaignId, candidateId: input.candidateId },
    });
    return {
      ok: false as const,
      message: safeMessage(error, "We couldn't publish this Strategy Candidate safely."),
    };
  }
}
