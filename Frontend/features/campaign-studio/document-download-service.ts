import "server-only";

import { getCampaignPilotById } from "@/features/admin/campaign-studio/services";
import { getCampaignPilotDocumentSlotBySlug } from "@/features/admin/campaign-studio/types";
import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
import { createPrivateFileSignedDownloadUrl } from "@/features/documents/storage";
import { DomainError, wrapSupabaseError } from "@/lib/errors";
import { ROUTES } from "@/lib/routes";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/utils";

const DOWNLOAD_ERROR_CODE = "campaign_document_download";

type DocumentVersionRow = {
  id: string;
  document_id: string;
  file_id: string;
};

type FileRow = {
  id: string;
  storage_path: string;
  original_name: string;
};

function downloadError(): never {
  throw new DomainError(
    DOWNLOAD_ERROR_CODE,
    "Campaign document download could not be verified.",
  );
}

export function isCampaignDocumentDownloadError(
  error: unknown,
): error is DomainError {
  return error instanceof DomainError && error.code === DOWNLOAD_ERROR_CODE;
}

export async function createCampaignPilotDocumentVersionDownload({
  campaignId,
  documentSlug,
  versionId,
}: {
  campaignId: string;
  documentSlug: string;
  versionId: string;
}) {
  const slot = getCampaignPilotDocumentSlotBySlug(documentSlug);
  const documentPath =
    isUuid(campaignId) && slot
      ? `${ROUTES.campaignStudio}/${campaignId}/documents/${slot.slug}`
      : ROUTES.campaignStudio;
  await requireCampaignStudioPilotUser(documentPath);

  if (!isUuid(campaignId) || !slot || !isUuid(versionId)) {
    downloadError();
  }

  const workspace = await getCampaignPilotById(campaignId);
  const document = workspace?.documents.find(
    (candidate) => candidate.slug === slot.slug,
  );
  if (!workspace || !document) {
    downloadError();
  }

  const admin = createAdminClient();
  const { data: versionData, error: versionError } = await admin
    .from("campaign_pilot_document_versions")
    .select("id, document_id, file_id")
    .eq("id", versionId)
    .eq("document_id", document.id)
    .maybeSingle();
  if (versionError) {
    throw wrapSupabaseError(
      versionError,
      "Could not verify Campaign document version download.",
    );
  }

  const version = versionData as DocumentVersionRow | null;
  if (
    !version ||
    version.id !== versionId ||
    version.document_id !== document.id ||
    !isUuid(version.file_id)
  ) {
    downloadError();
  }

  const { data: fileData, error: fileError } = await admin
    .from("files")
    .select("id, storage_path, original_name")
    .eq("id", version.file_id)
    .maybeSingle();
  if (fileError) {
    throw wrapSupabaseError(
      fileError,
      "Could not verify Campaign document file download.",
    );
  }

  const file = fileData as FileRow | null;
  if (
    !file ||
    file.id !== version.file_id ||
    !file.storage_path ||
    !file.original_name
  ) {
    downloadError();
  }

  return {
    downloadUrl: await createPrivateFileSignedDownloadUrl({
      storagePath: file.storage_path,
      downloadName: file.original_name,
    }),
  };
}
