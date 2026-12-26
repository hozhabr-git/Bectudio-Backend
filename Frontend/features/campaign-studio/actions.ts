"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { CampaignPilotFormState } from "@/features/admin/campaign-studio/form-state";
import {
  createCampaignPilot,
  deleteCampaignPilot,
} from "@/features/admin/campaign-studio/services";
import { getCampaignPilotDocumentSlotBySlug } from "@/features/admin/campaign-studio/types";
import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
import type { CampaignBrainBuildRequestFormState } from "@/features/campaign-studio/brain-build-request-form-state";
import {
  isCampaignBrainBuildRequestError,
  requestCampaignPilotBrainBuild,
} from "@/features/campaign-studio/brain-build-request-service";
import type { CampaignDocumentDownloadFormState } from "@/features/campaign-studio/document-download-form-state";
import {
  createCampaignPilotDocumentVersionDownload,
  isCampaignDocumentDownloadError,
} from "@/features/campaign-studio/document-download-service";
import type { CampaignDocumentUploadFormState } from "@/features/campaign-studio/document-upload-form-state";
import {
  isCampaignDocumentUploadError,
  uploadCampaignPilotDocument,
} from "@/features/campaign-studio/document-upload-service";
import { isDomainError } from "@/lib/errors";
import type { CampaignDocumentApprovalFormState } from "@/features/campaign-studio/document-approval-form-state";
import { approveCampaignPilotDocument, isCampaignDocumentApprovalError } from "@/features/campaign-studio/document-approval-service";
import { logServerError } from "@/lib/logging/server";
import {
  checkRequestRateLimit,
  RATE_LIMITED_MESSAGE,
} from "@/lib/rate-limit";
import { ROUTES } from "@/lib/routes";
import { isUuid } from "@/lib/utils";

function formString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function errorState(message: string): CampaignPilotFormState {
  return { status: "error", message };
}

function documentUploadErrorState(
  message: string,
): CampaignDocumentUploadFormState {
  return { status: "error", message };
}

function expectedDocumentUploadErrorState(
  error: unknown,
): CampaignDocumentUploadFormState {
  if (isCampaignDocumentUploadError(error)) {
    if (error.message === "File must be 10 MB or smaller.") {
      return documentUploadErrorState("PDF must be 10 MB or smaller.");
    }

    if (
      error.message ===
      "File extension, content type, or file signature is invalid."
    ) {
      return documentUploadErrorState("Choose a valid PDF file.");
    }

    if (
      error.message ===
      "This Campaign document changed. Refresh the page and try again."
    ) {
      return documentUploadErrorState(
        "This document changed while you were viewing it. Refresh the page and try again.",
      );
    }
  }

  return documentUploadErrorState("We couldn\u2019t upload this PDF. Try again.");
}

function documentDownloadErrorState(
  message: string,
): CampaignDocumentDownloadFormState {
  return { status: "error", message };
}

function brainBuildRequestErrorState(
  message: string,
): CampaignBrainBuildRequestFormState {
  return { status: "error", message };
}

function documentApprovalErrorState(message: string): CampaignDocumentApprovalFormState {
  return { status: "error", message };
}

export async function approveCampaignPilotDocumentAction(
  _previousState: CampaignDocumentApprovalFormState,
  formData: FormData,
): Promise<CampaignDocumentApprovalFormState> {
  const campaignId = formString(formData, "campaign_id");
  const documentType = formString(formData, "document_type");
  const documentSlug = formString(formData, "document_slug");
  const executionTrackKeys = formData
    .getAll("execution_track_keys")
    .flatMap((value) =>
      typeof value === "string" && value.trim() ? [value.trim()] : [],
    );
  const documentPath = isUuid(campaignId) && documentSlug ? `${ROUTES.campaignStudio}/${campaignId}/documents/${documentSlug}` : ROUTES.campaignStudio;
  const { profile } = await requireCampaignStudioPilotUser(documentPath);
  if (!isUuid(campaignId) || !documentSlug || !["CAMPAIGN_STRATEGY", "MEDIA_PLAN"].includes(documentType)) return documentApprovalErrorState("Document approval could not be verified.");
  try {
    await approveCampaignPilotDocument({
      campaignId,
      documentType: documentType as "CAMPAIGN_STRATEGY" | "MEDIA_PLAN",
      actorProfileId: profile.id,
      executionTrackKeys,
    });
  } catch (error) {
    if (!isCampaignDocumentApprovalError(error)) logServerError({ label: "[campaign-studio] document approval failed", error, metadata: { actor: profile.id, campaignId, documentType } });
    return documentApprovalErrorState(isCampaignDocumentApprovalError(error) ? error.message : "We couldn’t approve this document. Try again.");
  }
  revalidatePath(`${ROUTES.campaignStudio}/${campaignId}`);
  revalidatePath(documentPath);
  redirect(`${ROUTES.campaignStudio}/${campaignId}`);
}

export async function createCampaignPilotAction(
  _previousState: CampaignPilotFormState,
  formData: FormData,
): Promise<CampaignPilotFormState> {
  const { profile } = await requireCampaignStudioPilotUser(
    ROUTES.campaignStudio,
  );

  const brandId = formString(formData, "brand_id");
  const name = formString(formData, "campaign_name");
  const descriptionInput = formString(formData, "description");

  if (!brandId) {
    return errorState("Choose a Client Brand.");
  }
  if (!name) {
    return errorState("Enter the Campaign name.");
  }

  let campaignId: string;
  try {
    const campaign = await createCampaignPilot({
      brandId,
      name,
      description: descriptionInput || null,
      actorProfileId: profile.id,
    });
    campaignId = campaign.id;
  } catch (error) {
    logServerError({
      label: "[campaign-studio] create failed",
      error,
      metadata: { actor: profile.id, brandId },
    });

    if (
      isDomainError(error) &&
      (error.code === "CAMPAIGN_BRAND_INVALID" ||
        error.code === "CAMPAIGN_BRAND_NOT_FOUND")
    ) {
      return errorState("Choose an existing Client Brand.");
    }
    if (isDomainError(error) && error.code === "CAMPAIGN_NAME_REQUIRED") {
      return errorState("Enter the Campaign name.");
    }

    return errorState(
      "Campaign could not be created. No partial Campaign was kept.",
    );
  }

  revalidatePath(ROUTES.campaignStudio);
  redirect(`${ROUTES.campaignStudio}/${campaignId}`);
}

export type DeleteCampaignPilotActionResult =
  | { status: "success"; message: string }
  | { status: "error"; message: string };

export async function deleteCampaignPilotAction(
  formData: FormData,
): Promise<DeleteCampaignPilotActionResult> {
  const campaignId = formString(formData, "campaign_id");
  const { profile } = await requireCampaignStudioPilotUser(
    ROUTES.campaignStudio,
  );

  if (!isUuid(campaignId)) {
    return {
      status: "error",
      message: "Campaign deletion could not be verified.",
    };
  }

  try {
    await deleteCampaignPilot({
      campaignId,
      actorProfileId: profile.id,
    });
  } catch (error) {
    if (isDomainError(error)) {
      if (error.code === "CAMPAIGN_DELETE_FORBIDDEN") {
        return { status: "error", message: error.message };
      }
      if (error.code === "CAMPAIGN_DELETE_NOT_FOUND") {
        revalidatePath(ROUTES.campaignStudio);
        return { status: "success", message: "Campaign already deleted." };
      }
    }

    logServerError({
      label: "[campaign-studio] delete failed",
      error,
      metadata: { actor: profile.id, campaignId },
    });
    return {
      status: "error",
      message: "We couldn’t delete this Campaign. Try again.",
    };
  }

  revalidatePath(ROUTES.campaignStudio);
  return { status: "success", message: "Campaign deleted." };
}

export async function uploadCampaignPilotDocumentAction(
  _previousState: CampaignDocumentUploadFormState,
  formData: FormData,
): Promise<CampaignDocumentUploadFormState> {
  const campaignId = formString(formData, "campaign_id");
  const documentSlug = formString(formData, "document_slug");
  const expectedCurrentVersionIdInput = formString(
    formData,
    "expected_current_version_id",
  );
  const expectedCurrentVersionId = expectedCurrentVersionIdInput || null;
  const slot = getCampaignPilotDocumentSlotBySlug(documentSlug);
  const documentPath =
    isUuid(campaignId) && slot
      ? `${ROUTES.campaignStudio}/${campaignId}/documents/${slot.slug}`
      : ROUTES.campaignStudio;
  const { profile } = await requireCampaignStudioPilotUser(documentPath);

  if (
    !isUuid(campaignId) ||
    !slot ||
    (expectedCurrentVersionId !== null &&
      !isUuid(expectedCurrentVersionId))
  ) {
    return documentUploadErrorState(
      "Campaign document upload could not be verified.",
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size <= 0) {
    return documentUploadErrorState("Choose a PDF file to upload.");
  }

  const rateLimit = await checkRequestRateLimit({
    bucket: "file.upload",
    identifiers: [profile.id, campaignId, slot.slug],
    limit: 20,
    windowSeconds: 60 * 60,
  });
  if (!rateLimit.allowed) {
    return documentUploadErrorState(RATE_LIMITED_MESSAGE);
  }

  try {
    await uploadCampaignPilotDocument({
      campaignId,
      documentSlug: slot.slug,
      profileId: profile.id,
      actorRole: profile.global_role,
      expectedCurrentVersionId,
      file,
    });
  } catch (error) {
    if (!isCampaignDocumentUploadError(error)) {
      logServerError({
        label: "[campaign-studio] document upload failed",
        error,
        metadata: {
          actor: profile.id,
          campaignId,
          documentSlug: slot.slug,
        },
      });
    }

    return expectedDocumentUploadErrorState(error);
  }

  revalidatePath(ROUTES.campaignStudio);
  revalidatePath(`${ROUTES.campaignStudio}/${campaignId}`);
  revalidatePath(documentPath);
  redirect(documentPath);
}

export async function requestCampaignPilotBrainBuildAction(
  _previousState: CampaignBrainBuildRequestFormState,
  formData: FormData,
): Promise<CampaignBrainBuildRequestFormState> {
  const campaignId = formString(formData, "campaign_id");
  const campaignPath = isUuid(campaignId)
    ? `${ROUTES.campaignStudio}/${campaignId}`
    : ROUTES.campaignStudio;
  const { profile } = await requireCampaignStudioPilotUser(campaignPath);

  if (!isUuid(campaignId)) {
    return brainBuildRequestErrorState(
      "Campaign Brain build could not be verified.",
    );
  }

  try {
    await requestCampaignPilotBrainBuild({
      campaignId,
      actorProfileId: profile.id,
    });
  } catch (error) {
    if (!isCampaignBrainBuildRequestError(error)) {
      logServerError({
        label: "[campaign-studio] brain build request failed",
        error,
        metadata: { actor: profile.id, campaignId },
      });
    }

    return brainBuildRequestErrorState(
      isCampaignBrainBuildRequestError(error)
        ? error.message
        : "We couldn’t start the Campaign Brain build. Try again.",
    );
  }

  revalidatePath(ROUTES.campaignStudio);
  revalidatePath(campaignPath);
  redirect(campaignPath);
}

export async function downloadCampaignPilotDocumentVersionAction(
  _previousState: CampaignDocumentDownloadFormState,
  formData: FormData,
): Promise<CampaignDocumentDownloadFormState> {
  const campaignId = formString(formData, "campaign_id");
  const documentSlug = formString(formData, "document_slug");
  const versionId = formString(formData, "version_id");

  let downloadUrl: string;
  try {
    ({ downloadUrl } = await createCampaignPilotDocumentVersionDownload({
      campaignId,
      documentSlug,
      versionId,
    }));
  } catch (error) {
    if (!isCampaignDocumentDownloadError(error)) {
      logServerError({
        label: "[campaign-studio] document version download failed",
        error,
        metadata: { campaignId, documentSlug, versionId },
      });
    }

    return documentDownloadErrorState(
      "We couldn\u2019t download this version. Try again.",
    );
  }

  redirect(downloadUrl);
}
