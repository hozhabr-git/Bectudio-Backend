import "server-only";

import { DomainError } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/utils";

const CODE = "campaign_document_approval";
const APPROVABLE_TYPES = ["CAMPAIGN_STRATEGY", "MEDIA_PLAN"] as const;
export type CampaignPhaseTwoDocumentType = (typeof APPROVABLE_TYPES)[number];

export function isCampaignDocumentApprovalError(error: unknown): error is DomainError {
  return error instanceof DomainError && error.code === CODE;
}

const APPROVAL_CONFLICT_MESSAGES = new Set([
  "The current document version is required.",
  "Complete the three Campaign Reference Documents before approving Phase 02.",
  "Select at least one execution department before approving the Media Plan.",
  "Approved Media Plan execution departments are locked.",
]);

export function campaignDocumentApprovalErrorMessage(error: unknown) {
  if (!error || typeof error !== "object") {
    return "We couldn’t approve this document. Try again.";
  }
  const candidate = error as { code?: unknown; message?: unknown };
  if (
    candidate.code === "P0001" &&
    typeof candidate.message === "string" &&
    APPROVAL_CONFLICT_MESSAGES.has(candidate.message)
  ) {
    return candidate.message;
  }
  if (
    candidate.code === "22023" &&
    candidate.message === "The Media Plan contains an unavailable execution department."
  ) {
    return candidate.message;
  }
  return "We couldn’t approve this document. Try again.";
}

export async function approveCampaignPilotDocument({
  campaignId,
  documentType,
  actorProfileId,
  executionTrackKeys,
}: {
  campaignId: string;
  documentType: CampaignPhaseTwoDocumentType;
  actorProfileId: string;
  executionTrackKeys?: string[];
}) {
  if (!isUuid(campaignId) || !isUuid(actorProfileId) || !APPROVABLE_TYPES.includes(documentType)) {
    throw new DomainError(CODE, "Document approval could not be verified.");
  }

  const { data, error } = await createAdminClient().rpc(
    "approve_campaign_pilot_document_atomic",
    {
      p_campaign_pilot_id: campaignId,
      p_document_type: documentType,
      p_actor_id: actorProfileId,
      p_execution_track_keys:
        documentType === "MEDIA_PLAN" ? executionTrackKeys ?? [] : null,
    },
  );
  if (error) {
    throw new DomainError(CODE, campaignDocumentApprovalErrorMessage(error));
  }

  const row = (Array.isArray(data) ? data[0] : data) as {
    document_version_id?: unknown;
    review_status?: unknown;
    reused_existing_approval?: unknown;
  } | null;
  if (!row || !isUuid(row.document_version_id) || row.review_status !== "APPROVED") {
    throw new DomainError(CODE, "We couldn’t approve this document. Try again.");
  }
  return {
    documentVersionId: row.document_version_id,
    reviewStatus: "APPROVED" as const,
    reusedExistingApproval: row.reused_existing_approval === true,
  };
}
