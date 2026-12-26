import "server-only";

import {
  createPrivateFileSignedDownloadUrl,
  createPrivateFileSignedInlineUrl,
} from "@/features/documents/storage";
import { DomainError, wrapSupabaseError } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/utils";
import {
  campaignPilotDocumentSlots,
  campaignPilotBrainBuildStatuses,
  campaignPilotDocumentReviewStatuses,
  campaignPilotLifecycleStatuses,
  type CampaignPilot,
  type CampaignPilotBrainBuildPresentation,
  type CampaignPilotBrainBuildStatus,
  type CampaignPilotBrandOption,
  type CampaignPilotDocumentReviewStatus,
  type CampaignPilotDocumentSlotPresentation,
  type CampaignPilotDocumentType,
  type CampaignPilotDocumentVersionHistoryItem,
  type CampaignPilotDocumentWorkspaceData,
  type CampaignPilotLifecycleStatus,
  type CampaignPilotListItem,
  type CampaignPilotProgress,
  type CampaignPilotWorkspaceData,
  type CreateCampaignPilotInput,
  type CreatedCampaignPilot,
} from "@/features/admin/campaign-studio/types";
import { getMediaPlanExecutionTracks } from "@/features/campaign-studio/media-plan-execution-tracks";

type BrandRow = {
  id: string;
  name: string;
};

type CampaignListRow = {
  id: string;
  brand_id: string;
  name: string;
  description: string | null;
  lifecycle_status: string;
  created_by: string;
  created_at: string;
  updated_at: string;
};

type CampaignWorkspaceRow = CampaignListRow;

type DocumentRow = {
  id: string;
  campaign_pilot_id: string;
  document_type: string;
};

type CurrentVersionRow = {
  id: string;
  document_id: string;
  file_id: string;
  version_number: number;
  review_status: string;
};

type BrainBuildRow = {
  id: string;
  build_number: number;
  status: string;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

type FileRow = {
  id: string;
  storage_path: string;
  original_name: string;
  size_bytes: number | string | null;
};

type DocumentVersionDetailRow = {
  id: string;
  document_id: string;
  file_id: string;
  version_number: number;
  is_current: boolean;
  review_status: string;
  uploaded_by: string;
  created_at: string;
};

type UploaderRow = {
  id: string;
  full_name: string | null;
  email: string;
};

const campaignDocumentTypes = new Set<CampaignPilotDocumentType>(
  campaignPilotDocumentSlots.map((slot) => slot.type),
);

function lifecycleStatus(value: string): CampaignPilotLifecycleStatus {
  if (
    campaignPilotLifecycleStatuses.includes(
      value as CampaignPilotLifecycleStatus,
    )
  ) {
    return value as CampaignPilotLifecycleStatus;
  }

  throw new DomainError(
    "CAMPAIGN_LIFECYCLE_INVALID",
    "Campaign lifecycle status is invalid.",
  );
}

function documentType(value: string): CampaignPilotDocumentType {
  if (campaignDocumentTypes.has(value as CampaignPilotDocumentType)) {
    return value as CampaignPilotDocumentType;
  }

  throw new DomainError(
    "CAMPAIGN_DOCUMENT_TYPE_INVALID",
    "Campaign document type is invalid.",
  );
}

function documentReviewStatus(
  value: string,
): CampaignPilotDocumentReviewStatus {
  if (
    campaignPilotDocumentReviewStatuses.includes(
      value as CampaignPilotDocumentReviewStatus,
    )
  ) {
    return value as CampaignPilotDocumentReviewStatus;
  }

  throw new DomainError(
    "CAMPAIGN_DOCUMENT_REVIEW_STATUS_INVALID",
    "Campaign document review status is invalid.",
  );
}

function brainBuildStatus(value: string): CampaignPilotBrainBuildStatus {
  if (
    campaignPilotBrainBuildStatuses.includes(
      value as CampaignPilotBrainBuildStatus,
    )
  ) {
    return value as CampaignPilotBrainBuildStatus;
  }

  throw new DomainError(
    "CAMPAIGN_BRAIN_BUILD_STATUS_INVALID",
    "Campaign Brain build status is invalid.",
  );
}

function fileSizeBytes(value: number | string | null): number | null {
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function campaignProgress(
  documents: DocumentRow[],
  currentVersions: Map<string, CurrentVersionRow>,
): CampaignPilotProgress {
  const uploadedTypes = new Set(
    documents
      .filter((document) => currentVersions.has(document.id))
      .map((document) => documentType(document.document_type)),
  );
  const phaseOneUploaded = campaignPilotDocumentSlots.filter(
    (slot) => slot.phase === 1 && uploadedTypes.has(slot.type),
  ).length;
  const phaseTwoUploaded = campaignPilotDocumentSlots.filter((slot) => {
    if (slot.phase !== 2) return false;
    const document = documents.find(
      (item) => documentType(item.document_type) === slot.type,
    );
    return document
      ? currentVersions.get(document.id)?.review_status === "APPROVED"
      : false;
  }).length;

  return {
    uploaded: uploadedTypes.size,
    total: 5,
    phaseOneUploaded,
    phaseOneTotal: 3,
    phaseTwoUploaded,
    phaseTwoTotal: 2,
  };
}

function documentPresentations(
  documents: DocumentRow[],
  currentVersions: Map<string, CurrentVersionRow>,
): CampaignPilotDocumentSlotPresentation[] {
  const documentByType = new Map<CampaignPilotDocumentType, DocumentRow>();

  for (const document of documents) {
    documentByType.set(documentType(document.document_type), document);
  }

  if (
    documents.length !== campaignPilotDocumentSlots.length ||
    documentByType.size !== campaignPilotDocumentSlots.length
  ) {
    throw new DomainError(
      "CAMPAIGN_DOCUMENT_SLOTS_INVALID",
      "Campaign document slots are incomplete.",
    );
  }

  return campaignPilotDocumentSlots.map((slot) => {
    const document = documentByType.get(slot.type);
    if (!document) {
      throw new DomainError(
        "CAMPAIGN_DOCUMENT_SLOTS_INVALID",
        "Campaign document slots are incomplete.",
      );
    }

    const currentVersion = currentVersions.get(document.id);

    return {
      id: document.id,
      type: slot.type,
      slug: slot.slug,
      title: slot.title,
      phase: slot.phase,
      phaseLabel: slot.phaseLabel,
      description: slot.description,
      requirementLabel: slot.requirementLabel,
      approvalRequired: slot.approvalRequired,
      hasCurrentVersion: Boolean(currentVersion),
      currentVersion: currentVersion
        ? {
            id: currentVersion.id,
            fileId: currentVersion.file_id,
            versionNumber: currentVersion.version_number,
            reviewStatus: documentReviewStatus(currentVersion.review_status),
          }
        : null,
    };
  });
}

async function currentVersionsByDocumentId(
  documentRows: DocumentRow[],
): Promise<Map<string, CurrentVersionRow>> {
  if (documentRows.length === 0) {
    return new Map();
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("campaign_pilot_document_versions")
    .select("id, document_id, file_id, version_number, review_status")
    .in(
      "document_id",
      documentRows.map((document) => document.id),
    )
    .eq("is_current", true);

  if (error) {
    throw wrapSupabaseError(
      error,
      "Could not load Campaign Pilot document versions",
    );
  }

  return new Map(
    ((data ?? []) as CurrentVersionRow[]).map((row) => [row.document_id, row]),
  );
}

export async function listCampaignPilotBrands(): Promise<
  CampaignPilotBrandOption[]
> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("brands")
    .select("id, name")
    .order("name", { ascending: true });

  if (error) {
    throw wrapSupabaseError(error, "Could not load Campaign Pilot brands");
  }

  return (data ?? []).map((row) => {
    const brand = row as BrandRow;
    return { id: brand.id, name: brand.name };
  });
}

export async function listCampaignPilots(): Promise<CampaignPilotListItem[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("campaign_pilots")
    .select(
      "id, brand_id, name, description, lifecycle_status, created_by, created_at, updated_at",
    )
    .order("created_at", { ascending: false });

  if (error) {
    throw wrapSupabaseError(error, "Could not load Campaign Pilots");
  }

  const campaigns = (data ?? []) as CampaignListRow[];
  if (campaigns.length === 0) {
    return [];
  }

  const campaignIds = campaigns.map((campaign) => campaign.id);
  const brandIds = Array.from(
    new Set(campaigns.map((campaign) => campaign.brand_id)),
  );
  const [brandResult, documentResult] = await Promise.all([
    admin.from("brands").select("id, name").in("id", brandIds),
    admin
      .from("campaign_pilot_documents")
      .select("id, campaign_pilot_id, document_type")
      .in("campaign_pilot_id", campaignIds),
  ]);

  if (brandResult.error) {
    throw wrapSupabaseError(
      brandResult.error,
      "Could not verify Campaign Pilot brands",
    );
  }
  if (documentResult.error) {
    throw wrapSupabaseError(
      documentResult.error,
      "Could not load Campaign Pilot document slots",
    );
  }

  const brands = new Map(
    ((brandResult.data ?? []) as BrandRow[]).map((brand) => [brand.id, brand]),
  );
  const documents = (documentResult.data ?? []) as DocumentRow[];
  const currentVersions = await currentVersionsByDocumentId(documents);
  const documentsByCampaign = new Map<string, DocumentRow[]>();

  for (const document of documents) {
    const existing = documentsByCampaign.get(document.campaign_pilot_id);
    if (existing) {
      existing.push(document);
    } else {
      documentsByCampaign.set(document.campaign_pilot_id, [document]);
    }
  }

  return campaigns.map((campaign) => {
    const brand = brands.get(campaign.brand_id);
    if (!brand) {
      throw new DomainError(
        "CAMPAIGN_BRAND_MISSING",
        "Campaign Client Brand could not be verified.",
      );
    }

    const campaignDocuments = documentsByCampaign.get(campaign.id) ?? [];
    documentPresentations(campaignDocuments, currentVersions);

    return {
      id: campaign.id,
      name: campaign.name,
      description: campaign.description,
      brand: { id: brand.id, name: brand.name },
      lifecycleStatus: lifecycleStatus(campaign.lifecycle_status),
      createdBy: campaign.created_by,
      createdAt: campaign.created_at,
      updatedAt: campaign.updated_at,
      progress: campaignProgress(campaignDocuments, currentVersions),
    };
  });
}

export async function getCampaignPilotById(
  campaignId: string,
): Promise<CampaignPilotWorkspaceData | null> {
  if (!isUuid(campaignId)) {
    return null;
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("campaign_pilots")
    .select(
      "id, brand_id, name, description, lifecycle_status, created_by, created_at, updated_at",
    )
    .eq("id", campaignId)
    .maybeSingle();

  if (error) {
    throw wrapSupabaseError(error, "Could not load Campaign Pilot");
  }
  if (!data) {
    return null;
  }

  const campaignRow = data as CampaignWorkspaceRow;
  const [brandResult, documentResult, brainBuildResult, proposalReadyResult, proposalKnowledgeResult] =
    await Promise.all([
      admin
        .from("brands")
        .select("id, name")
        .eq("id", campaignRow.brand_id)
        .maybeSingle(),
      admin
        .from("campaign_pilot_documents")
        .select("id, campaign_pilot_id, document_type")
        .eq("campaign_pilot_id", campaignRow.id),
      admin
        .from("campaign_pilot_brain_builds")
        .select(
          "id, build_number, status, started_at, completed_at, created_at, updated_at",
        )
        .eq("campaign_pilot_id", campaignRow.id)
        .order("build_number", { ascending: false })
        .limit(10),
      admin
        .from("campaign_key_visual_moodboards")
        .select("id")
        .eq("campaign_pilot_id", campaignRow.id)
        .eq("status", "READY_FOR_PROPOSAL")
        .limit(1),
      admin
        .from("campaign_approved_knowledge_artifacts")
        .select("brain_build_id,artifact_key,openai_file_id,vector_store_file_id")
        .eq("campaign_pilot_id", campaignRow.id)
        .eq("stage_key", "VISUAL_DEVELOPMENT")
        .eq("ingestion_status", "READY")
        .in("artifact_key", ["visual-development", "key-visual-image-knowledge", "moodboard-image-knowledge"]),
    ]);

  if (brandResult.error) {
    throw wrapSupabaseError(
      brandResult.error,
      "Could not verify Campaign Pilot Brand",
    );
  }
  if (!brandResult.data) {
    throw new DomainError(
      "CAMPAIGN_BRAND_MISSING",
      "Campaign Client Brand could not be verified.",
    );
  }
  if (documentResult.error) {
    throw wrapSupabaseError(
      documentResult.error,
      "Could not load Campaign Pilot document slots",
    );
  }
  if (brainBuildResult.error) {
    throw wrapSupabaseError(
      brainBuildResult.error,
      "Could not load Campaign Brain build status",
    );
  }
  if (proposalReadyResult.error) {
    throw wrapSupabaseError(
      proposalReadyResult.error,
      "Could not load Proposal Builder readiness",
    );
  }
  if (proposalKnowledgeResult.error) {
    throw wrapSupabaseError(
      proposalKnowledgeResult.error,
      "Could not load approved Visual Development knowledge",
    );
  }

  const brandRow = brandResult.data as BrandRow;
  const documentRows = (documentResult.data ?? []) as DocumentRow[];
  const currentVersions = await currentVersionsByDocumentId(documentRows);
  const brainBuildRows = (brainBuildResult.data ?? []) as BrainBuildRow[];
  const presentBrainBuild = (
    row: BrainBuildRow | null | undefined,
  ): CampaignPilotBrainBuildPresentation | null =>
    row
      ? {
          id: row.id,
          buildNumber: row.build_number,
          status: brainBuildStatus(row.status),
          startedAt: row.started_at,
          completedAt: row.completed_at,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        }
      : null;
  const brainBuildRow =
    brainBuildRows.find((build) => build.status === "READY") ??
    brainBuildRows[0] ??
    null;
  const brainBuild = presentBrainBuild(brainBuildRow);
  const latestBrainBuild = presentBrainBuild(brainBuildRows[0]);
  const proposalKnowledgeKeys = new Set(
    (proposalKnowledgeResult.data ?? [])
      .filter((row) => row.brain_build_id === brainBuildRow?.id && row.openai_file_id && row.vector_store_file_id)
      .map((row) => row.artifact_key),
  );
  const proposalKnowledgeReady = ["visual-development", "key-visual-image-knowledge", "moodboard-image-knowledge"]
    .every((key) => proposalKnowledgeKeys.has(key));
  const campaign: CampaignPilot = {
    id: campaignRow.id,
    brandId: campaignRow.brand_id,
    name: campaignRow.name,
    description: campaignRow.description,
    lifecycleStatus: lifecycleStatus(campaignRow.lifecycle_status),
    createdBy: campaignRow.created_by,
    createdAt: campaignRow.created_at,
    updatedAt: campaignRow.updated_at,
  };

  return {
    campaign,
    brand: { id: brandRow.id, name: brandRow.name },
    documents: documentPresentations(documentRows, currentVersions),
    progress: campaignProgress(documentRows, currentVersions),
    brainBuild,
    latestBrainBuild,
    proposalBuilderReady: Boolean(proposalReadyResult.data?.length) && proposalKnowledgeReady,
  };
}

export async function getCampaignPilotDocumentBySlug(
  campaignId: string,
  documentSlug: string,
): Promise<CampaignPilotDocumentWorkspaceData | null> {
  const workspace = await getCampaignPilotById(campaignId);
  if (!workspace) {
    return null;
  }

  const document = workspace.documents.find(
    (candidate) => candidate.slug === documentSlug,
  );
  if (!document) {
    return null;
  }

  const fileId = document.currentVersion?.fileId;
  if (!fileId) {
    return {
      workspace,
      document,
      signedUrl: null,
      inlineUrl: null,
      fileName: null,
      versionHistory: [],
    };
  }

  const admin = createAdminClient();
  const { data: versionData, error: versionError } = await admin
    .from("campaign_pilot_document_versions")
    .select(
      "id, document_id, file_id, version_number, is_current, review_status, uploaded_by, created_at",
    )
    .eq("document_id", document.id)
    .order("version_number", { ascending: false });

  if (versionError) {
    throw wrapSupabaseError(
      versionError,
      "Could not load Campaign document version history",
    );
  }

  const versionRows = (versionData ?? []) as DocumentVersionDetailRow[];
  const currentVersionRow = versionRows.find((version) => version.is_current);
  if (!currentVersionRow) {
    throw new DomainError(
      "CAMPAIGN_DOCUMENT_VERSION_MISSING",
      "Campaign document version could not be verified.",
    );
  }

  const fileIds = Array.from(
    new Set(versionRows.map((version) => version.file_id)),
  );
  const uploaderIds = Array.from(
    new Set(versionRows.map((version) => version.uploaded_by)),
  );
  const [fileResult, uploaderResult] = await Promise.all([
    admin
      .from("files")
      .select("id, storage_path, original_name, size_bytes")
      .in("id", fileIds),
    admin
      .from("users_profile")
      .select("id, full_name, email")
      .in("id", uploaderIds),
  ]);

  if (fileResult.error) {
    throw wrapSupabaseError(
      fileResult.error,
      "Could not load Campaign document files",
    );
  }
  if (uploaderResult.error) {
    throw wrapSupabaseError(
      uploaderResult.error,
      "Could not load Campaign document uploaders",
    );
  }

  const files = new Map(
    ((fileResult.data ?? []) as FileRow[]).map((file) => [file.id, file]),
  );
  const uploaders = new Map(
    ((uploaderResult.data ?? []) as UploaderRow[]).map((uploader) => [
      uploader.id,
      uploader,
    ]),
  );
  const versionHistory: CampaignPilotDocumentVersionHistoryItem[] =
    versionRows.map((version) => {
      const file = files.get(version.file_id);
      const uploader = uploaders.get(version.uploaded_by);
      if (!file || !uploader) {
        throw new DomainError(
          "CAMPAIGN_DOCUMENT_HISTORY_INCOMPLETE",
          "Campaign document history could not be verified.",
        );
      }

      return {
        id: version.id,
        fileId: version.file_id,
        fileName: file.original_name,
        fileSizeBytes: fileSizeBytes(file.size_bytes),
        versionNumber: version.version_number,
        isCurrent: version.is_current,
        reviewStatus: documentReviewStatus(version.review_status),
        uploadedBy: {
          id: uploader.id,
          label: uploader.full_name?.trim() || uploader.email,
        },
        uploadedAt: version.created_at,
      };
    });
  const currentFile = files.get(currentVersionRow.file_id);
  if (!currentFile) {
    throw new DomainError(
      "CAMPAIGN_DOCUMENT_FILE_MISSING",
      "Campaign document file could not be verified.",
    );
  }

  const [signedUrl, inlineUrl] = await Promise.all([
    createPrivateFileSignedDownloadUrl({
      storagePath: currentFile.storage_path,
      downloadName: currentFile.original_name,
    }),
    createPrivateFileSignedInlineUrl({
      storagePath: currentFile.storage_path,
    }),
  ]);

  const resolvedDocument: CampaignPilotDocumentSlotPresentation = {
    ...document,
    hasCurrentVersion: true,
    currentVersion: {
      id: currentVersionRow.id,
      fileId: currentVersionRow.file_id,
      versionNumber: currentVersionRow.version_number,
      reviewStatus: documentReviewStatus(currentVersionRow.review_status),
    },
  };
  const resolvedWorkspace: CampaignPilotWorkspaceData = {
    ...workspace,
    documents: workspace.documents.map((candidate) =>
      candidate.id === resolvedDocument.id ? resolvedDocument : candidate,
    ),
  };

  return {
    workspace: resolvedWorkspace,
    document: resolvedDocument,
    signedUrl,
    inlineUrl,
    fileName: currentFile.original_name,
    versionHistory,
    mediaPlanExecutionTracks:
      resolvedDocument.type === "MEDIA_PLAN"
        ? await getMediaPlanExecutionTracks({
            campaignId,
            documentVersionId: currentVersionRow.id,
            reviewStatus: currentVersionRow.review_status,
          })
        : undefined,
  };
}

export async function createCampaignPilot(
  input: CreateCampaignPilotInput,
): Promise<CreatedCampaignPilot> {
  const name = input.name.trim();
  const description = input.description?.trim() || null;

  if (!isUuid(input.brandId)) {
    throw new DomainError(
      "CAMPAIGN_BRAND_INVALID",
      "Choose an existing Client Brand.",
    );
  }
  if (!isUuid(input.actorProfileId)) {
    throw new DomainError(
      "CAMPAIGN_ACTOR_INVALID",
      "Campaign actor could not be verified.",
    );
  }
  if (!name) {
    throw new DomainError("CAMPAIGN_NAME_REQUIRED", "Enter the Campaign name.");
  }

  const admin = createAdminClient();
  const { data: brandData, error: brandError } = await admin
    .from("brands")
    .select("id, name")
    .eq("id", input.brandId)
    .maybeSingle();

  if (brandError) {
    throw wrapSupabaseError(
      brandError,
      "Could not verify Campaign Client Brand",
    );
  }
  if (!brandData) {
    throw new DomainError(
      "CAMPAIGN_BRAND_NOT_FOUND",
      "Choose an existing Client Brand.",
    );
  }

  const brand = brandData as BrandRow;
  const { data: campaignId, error: createError } = await admin.rpc(
    "create_campaign_pilot_atomic",
    {
      p_brand_id: brand.id,
      p_name: name,
      p_description: description,
      p_created_by: input.actorProfileId,
    },
  );

  if (createError) {
    throw wrapSupabaseError(createError, "Could not create Campaign Pilot");
  }
  if (typeof campaignId !== "string" || !isUuid(campaignId)) {
    throw new Error("Campaign Pilot creation returned no Campaign.");
  }

  return {
    id: campaignId,
    brand: { id: brand.id, name: brand.name },
    name,
    description,
  };
}

export async function deleteCampaignPilot(input: {
  campaignId: string;
  actorProfileId: string;
}): Promise<void> {
  if (!isUuid(input.campaignId)) {
    throw new DomainError(
      "CAMPAIGN_DELETE_INVALID",
      "Campaign deletion could not be verified.",
    );
  }
  if (!isUuid(input.actorProfileId)) {
    throw new DomainError(
      "CAMPAIGN_ACTOR_INVALID",
      "Campaign actor could not be verified.",
    );
  }

  const admin = createAdminClient();
  const { data: deletedCampaignId, error } = await admin.rpc(
    "delete_campaign_pilot_atomic",
    {
      p_campaign_pilot_id: input.campaignId,
      p_actor_profile_id: input.actorProfileId,
    },
  );

  if (error) {
    if (error.code === "42501") {
      throw new DomainError(
        "CAMPAIGN_DELETE_FORBIDDEN",
        "Only the person who created this Campaign can delete it.",
      );
    }
    if (error.code === "P0002") {
      throw new DomainError(
        "CAMPAIGN_DELETE_NOT_FOUND",
        "This Campaign no longer exists.",
      );
    }
    throw wrapSupabaseError(error, "Could not delete Campaign Pilot");
  }

  if (deletedCampaignId !== input.campaignId) {
    throw new Error("Campaign deletion returned an unexpected result.");
  }
}
