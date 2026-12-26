import "server-only";

import { randomUUID } from "node:crypto";

import { getCampaignPilotById } from "@/features/admin/campaign-studio/services";
import {
  campaignPilotDocumentReviewStatuses,
  getCampaignPilotDocumentSlotBySlug,
  type CampaignPilotDocumentReviewStatus,
} from "@/features/admin/campaign-studio/types";
import { buildStoragePath } from "@/features/documents/schema";
import { uploadPrivateFile } from "@/features/documents/storage";
import {
  processPendingStorageCleanups,
  removePrivateFileOrQueue,
} from "@/features/documents/storage-cleanup";
import { logAudit } from "@/lib/audit/logAudit";
import { DomainError, isDomainErrorWithCode } from "@/lib/errors";
import { logServerError } from "@/lib/logging/server";
import { validateSecureUpload } from "@/lib/security/file-upload";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/utils";

const CODE = "campaign_document_upload";

type AttachedCampaignDocumentVersionRow = {
  document_version_id: string;
  file_id: string;
  version_number: number;
  review_status: string;
  replaced_document_version_id: string | null;
  stale_brain_build_id: string | null;
};

function uploadError(message: string): never {
  throw new DomainError(CODE, message);
}

export function isCampaignDocumentUploadError(
  error: unknown,
): error is DomainError {
  return isDomainErrorWithCode(error, CODE);
}

function attachedVersionRow(
  data: unknown,
): AttachedCampaignDocumentVersionRow | null {
  const candidate = Array.isArray(data) ? data[0] : data;
  if (!candidate || typeof candidate !== "object") return null;

  const row = candidate as Partial<AttachedCampaignDocumentVersionRow>;
  return typeof row.document_version_id === "string" &&
    typeof row.file_id === "string" &&
    typeof row.version_number === "number" &&
    typeof row.review_status === "string"
    ? (row as AttachedCampaignDocumentVersionRow)
    : null;
}

function verifiedCommittedVersionRow(
  data: unknown,
): AttachedCampaignDocumentVersionRow | null {
  if (!data || typeof data !== "object") return null;
  const row = data as {
    id?: unknown;
    file_id?: unknown;
    version_number?: unknown;
    review_status?: unknown;
  };
  if (
    typeof row.id !== "string" ||
    typeof row.file_id !== "string" ||
    typeof row.version_number !== "number" ||
    typeof row.review_status !== "string"
  ) {
    return null;
  }

  return {
    document_version_id: row.id,
    file_id: row.file_id,
    version_number: row.version_number,
    review_status: row.review_status,
    replaced_document_version_id: null,
    stale_brain_build_id: null,
  };
}

export async function uploadCampaignPilotDocument({
  campaignId,
  documentSlug,
  profileId,
  actorRole,
  expectedCurrentVersionId = null,
  file,
}: {
  campaignId: string;
  documentSlug: string;
  profileId: string;
  actorRole: string | null;
  expectedCurrentVersionId?: string | null;
  file: File;
}) {
  if (
    !isUuid(campaignId) ||
    !isUuid(profileId) ||
    (expectedCurrentVersionId !== null &&
      !isUuid(expectedCurrentVersionId))
  ) {
    uploadError("Campaign document upload could not be verified.");
  }

  const slot = getCampaignPilotDocumentSlotBySlug(documentSlug);
  if (!slot) {
    uploadError("Choose an existing Campaign document.");
  }

  const workspace = await getCampaignPilotById(campaignId);
  const document = workspace?.documents.find(
    (candidate) => candidate.slug === slot.slug,
  );

  if (!workspace || !document) {
    uploadError("Campaign document could not be found.");
  }
  const actualCurrentVersionId = document.currentVersion?.id ?? null;
  if (actualCurrentVersionId !== expectedCurrentVersionId) {
    uploadError(
      "This Campaign document changed. Refresh the page and try again.",
    );
  }
  const secureUpload = await validateSecureUpload({
    file,
    allowedKinds: ["PDF"],
  });
  if (!secureUpload.ok) {
    uploadError(secureUpload.message);
  }

  const fileId = randomUUID();
  const versionId = randomUUID();
  const storagePath = buildStoragePath({
    brandId: workspace.brand.id,
    fileId,
    originalName: file.name,
  });
  await uploadPrivateFile({
    storagePath,
    file,
    mimeType: secureUpload.mimeType,
  });

  const admin = createAdminClient();
  const { data: attachData, error: attachError } = await admin.rpc(
    "attach_campaign_pilot_document_version_atomic",
    {
      p_campaign_pilot_id: workspace.campaign.id,
      p_document_id: document.id,
      p_expected_current_version_id: expectedCurrentVersionId,
      p_uploaded_by: profileId,
      p_file_id: fileId,
      p_version_id: versionId,
      p_storage_path: storagePath,
      p_original_name: file.name,
      p_mime_type: secureUpload.mimeType,
      p_size_bytes: file.size,
    },
  );

  let attachedVersion = attachedVersionRow(attachData);
  if (attachError || !attachedVersion) {
    const { data: committedVersion, error: verificationError } = await admin
      .from("campaign_pilot_document_versions")
      .select("id, file_id, version_number, review_status")
      .eq("id", versionId)
      .eq("file_id", fileId)
      .maybeSingle();

    if (verificationError) {
      logServerError({
        label: "[campaign-studio] upload commit verification failed",
        error: verificationError,
        metadata: { campaignId, documentId: document.id, fileId, versionId },
      });
      throw (
        attachError ??
        new Error("Campaign document version was not returned.")
      );
    }

    attachedVersion = verifiedCommittedVersionRow(committedVersion);
    if (!attachedVersion) {
      await removePrivateFileOrQueue({
        storagePath,
        fileId,
        reason: "UPLOAD_ROLLBACK",
      });
      await processPendingStorageCleanups(fileId, 1);

      if (attachError?.code === "40001") {
        uploadError(
          "This Campaign document changed. Refresh the page and try again.",
        );
      }
      throw (
        attachError ?? new Error("Campaign document version was not created.")
      );
    }
  }

  if (
    !campaignPilotDocumentReviewStatuses.includes(
      attachedVersion.review_status as CampaignPilotDocumentReviewStatus,
    )
  ) {
    throw new Error("Campaign document review status was invalid.");
  }
  const reviewStatus =
    attachedVersion.review_status as CampaignPilotDocumentReviewStatus;

  await logAudit({
    actorUserId: profileId,
    actorRole,
    brandId: workspace.brand.id,
    action: "file_uploaded",
    entityType: "campaign_pilot_document_version",
    entityId: versionId,
    after: {
      campaign_id: workspace.campaign.id,
      document_id: document.id,
      document_type: document.type,
      file_id: fileId,
      version_number: attachedVersion.version_number,
      review_status: reviewStatus,
      replaced_document_version_id:
        attachedVersion.replaced_document_version_id,
      stale_brain_build_id: attachedVersion.stale_brain_build_id,
    },
  });

  await processPendingStorageCleanups(undefined, 3);

  return {
    fileId,
    versionId,
    versionNumber: attachedVersion.version_number,
    reviewStatus,
    replacedVersionId: attachedVersion.replaced_document_version_id,
    staleBrainBuildId: attachedVersion.stale_brain_build_id,
  };
}
