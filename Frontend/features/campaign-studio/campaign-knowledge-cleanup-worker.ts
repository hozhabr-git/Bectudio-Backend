import "server-only";

import { supersedeApprovedCampaignKnowledge } from "@/features/campaign-studio/approved-knowledge-sync";
import { logAudit } from "@/lib/audit/logAudit";
import { logServerError } from "@/lib/logging/server";
import { createAdminClient } from "@/lib/supabase/admin";

type CleanupClaim = {
  publication_id: string;
  campaign_pilot_id: string;
  brain_build_id: string;
  campaign_vector_store_id: string;
  knowledge_ledger_id: string;
  attempt_count: number;
};

export type CampaignKnowledgeCleanupResult =
  | { status: "idle" }
  | { status: "complete"; publicationId: string; attemptCount: number }
  | { status: "retrying" | "terminal"; publicationId: string; attemptCount: number };

async function claimCleanup(publicationId?: string): Promise<CleanupClaim | null> {
  const { data, error } = await createAdminClient().rpc(
    "claim_campaign_creative_foundation_knowledge_cleanup",
    { p_publication_id: publicationId ?? null },
  );
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return row ? row as CleanupClaim : null;
}

/**
 * Reconciles one active publication. The claim is leased in Postgres, so cron,
 * an activation request and a Platform Owner retry cannot process it together.
 */
export async function processPendingCampaignKnowledgeCleanup(
  publicationId?: string,
): Promise<CampaignKnowledgeCleanupResult> {
  const claim = await claimCleanup(publicationId);
  if (!claim) return { status: "idle" };

  try {
    await supersedeApprovedCampaignKnowledge({
      campaignId: claim.campaign_pilot_id,
      brainBuildId: claim.brain_build_id,
      vectorStoreId: claim.campaign_vector_store_id,
      stage: "CREATIVE_STRATEGY",
      artifactKey: "creative-strategy",
      keepLedgerId: claim.knowledge_ledger_id,
    });
    const { data: completed, error } = await createAdminClient().rpc(
      "complete_campaign_creative_foundation_knowledge_cleanup",
      {
        p_publication_id: claim.publication_id,
        p_knowledge_ledger_id: claim.knowledge_ledger_id,
      },
    );
    if (error) throw error;
    if (completed !== true) throw new Error("Knowledge cleanup claim became stale.");
    await logAudit({
      brandId: null,
      action: "campaign_knowledge_cleanup_completed",
      entityType: "campaign_creative_foundation_publications",
      entityId: claim.publication_id,
      after: { attempt_count: claim.attempt_count },
    });
    return {
      status: "complete",
      publicationId: claim.publication_id,
      attemptCount: claim.attempt_count,
    };
  } catch (error) {
    const { data: failedStatus, error: failError } = await createAdminClient().rpc(
      "fail_campaign_creative_foundation_knowledge_cleanup",
      {
        p_publication_id: claim.publication_id,
        p_knowledge_ledger_id: claim.knowledge_ledger_id,
        p_sanitized_error: "Provider cleanup needs another attempt.",
      },
    );
    if (failError) {
      logServerError({
        label: "[campaign-studio] Knowledge cleanup state reconciliation failed",
        error: failError,
        metadata: { publicationId: claim.publication_id },
      });
    }
    logServerError({
      label: "[campaign-studio] Approved knowledge cleanup will be retried",
      error,
      metadata: {
        publicationId: claim.publication_id,
        attemptCount: claim.attempt_count,
        terminal: failedStatus === "FAILED_TERMINAL",
      },
    });
    await logAudit({
      brandId: null,
      action: "campaign_knowledge_cleanup_failed",
      entityType: "campaign_creative_foundation_publications",
      entityId: claim.publication_id,
      after: {
        attempt_count: claim.attempt_count,
        status: failedStatus === "FAILED_TERMINAL" ? "FAILED_TERMINAL" : "FAILED",
      },
    });
    return {
      status: failedStatus === "FAILED_TERMINAL" ? "terminal" : "retrying",
      publicationId: claim.publication_id,
      attemptCount: claim.attempt_count,
    };
  }
}
