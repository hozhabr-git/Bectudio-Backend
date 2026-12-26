import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/admin/campaign-studio/services", () => ({
  getCampaignPilotById: vi.fn(),
}));
vi.mock("@/features/documents/storage", () => ({
  uploadPrivateFile: vi.fn(),
}));
vi.mock("@/features/documents/storage-cleanup", () => ({
  processPendingStorageCleanups: vi.fn(),
  removePrivateFileOrQueue: vi.fn(),
}));
vi.mock("@/lib/audit/logAudit", () => ({
  logAudit: vi.fn(),
}));
vi.mock("@/lib/logging/server", () => ({
  logServerError: vi.fn(),
}));
vi.mock("@/lib/security/file-upload", () => ({
  validateSecureUpload: vi.fn(),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(),
}));

import { getCampaignPilotById } from "@/features/admin/campaign-studio/services";
import { uploadCampaignPilotDocument } from "@/features/campaign-studio/document-upload-service";
import { uploadPrivateFile } from "@/features/documents/storage";
import {
  processPendingStorageCleanups,
  removePrivateFileOrQueue,
} from "@/features/documents/storage-cleanup";
import { logAudit } from "@/lib/audit/logAudit";
import { validateSecureUpload } from "@/lib/security/file-upload";
import { createAdminClient } from "@/lib/supabase/admin";

const mockedGetCampaignPilotById = vi.mocked(getCampaignPilotById);
const mockedUploadPrivateFile = vi.mocked(uploadPrivateFile);
const mockedProcessPendingStorageCleanups = vi.mocked(
  processPendingStorageCleanups,
);
const mockedRemovePrivateFileOrQueue = vi.mocked(removePrivateFileOrQueue);
const mockedLogAudit = vi.mocked(logAudit);
const mockedValidateSecureUpload = vi.mocked(validateSecureUpload);
const mockedCreateAdminClient = vi.mocked(createAdminClient);

const BRAND_ID = "11111111-1111-4111-8111-111111111111";
const ACTOR_ID = "22222222-2222-4222-8222-222222222222";
const CAMPAIGN_ID = "33333333-3333-4333-8333-333333333333";
const FILE_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const VERSION_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const EXISTING_VERSION_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const STALE_VERSION_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

function workspace({
  approvalRequired = false,
  currentVersion = false,
}: {
  approvalRequired?: boolean;
  currentVersion?: boolean;
} = {}) {
  const slug = approvalRequired ? "campaign-strategy" : "client-brief";
  const type = approvalRequired ? "CAMPAIGN_STRATEGY" : "CLIENT_BRIEF";
  return {
    campaign: {
      id: CAMPAIGN_ID,
      brandId: BRAND_ID,
      name: "Summer Campaign",
      description: null,
      lifecycleStatus: "DRAFT",
      createdBy: ACTOR_ID,
      createdAt: "2026-07-29T08:00:00.000Z",
      updatedAt: "2026-07-29T08:00:00.000Z",
    },
    brand: { id: BRAND_ID, name: "Atlas" },
    documents: [
      {
        id: "document-1",
        type,
        slug,
        title: approvalRequired ? "Campaign Strategy" : "Client Brief",
        phase: approvalRequired ? 2 : 1,
        phaseLabel: approvalRequired
          ? "Prepare reviewed strategy"
          : "Campaign Reference Documents",
        description: "Campaign input",
        requirementLabel: "PDF",
        approvalRequired,
        hasCurrentVersion: currentVersion,
        currentVersion: currentVersion
          ? {
              id: EXISTING_VERSION_ID,
              fileId: "file-existing",
              versionNumber: 1,
              reviewStatus: approvalRequired ? "DRAFT" : "NOT_REQUIRED",
            }
          : null,
      },
    ],
    progress: {
      uploaded: currentVersion ? 1 : 0,
      total: 5,
      phaseOneUploaded: currentVersion && !approvalRequired ? 1 : 0,
      phaseOneTotal: 3,
      phaseTwoUploaded: currentVersion && approvalRequired ? 1 : 0,
      phaseTwoTotal: 2,
    },
    brainBuild: null,
  } as never;
}

function attachedRow({
  versionNumber = 1,
  reviewStatus = "NOT_REQUIRED",
  replacedVersionId = null,
  staleBrainBuildId = null,
}: {
  versionNumber?: number;
  reviewStatus?: "NOT_REQUIRED" | "DRAFT";
  replacedVersionId?: string | null;
  staleBrainBuildId?: string | null;
} = {}) {
  return {
    document_version_id: VERSION_ID,
    file_id: FILE_ID,
    version_number: versionNumber,
    review_status: reviewStatus,
    replaced_document_version_id: replacedVersionId,
    stale_brain_build_id: staleBrainBuildId,
  };
}

function adminClient({
  rpcData = [attachedRow()],
  rpcError = null,
  committedVersion = null,
  verificationError = null,
}: {
  rpcData?: unknown;
  rpcError?: unknown;
  committedVersion?: unknown;
  verificationError?: unknown;
} = {}) {
  const maybeSingle = vi.fn().mockResolvedValue({
    data: committedVersion,
    error: verificationError,
  });
  const versionQuery: Record<string, unknown> = {
    select: vi.fn(() => versionQuery),
    eq: vi.fn(() => versionQuery),
    maybeSingle,
  };
  const from = vi.fn((table: string) => {
    if (table === "campaign_pilot_document_versions") return versionQuery;
    throw new Error(`Unexpected direct table write: ${table}`);
  });
  const rpc = vi.fn().mockResolvedValue({ data: rpcData, error: rpcError });
  const client = { from, rpc };
  mockedCreateAdminClient.mockReturnValue(client as never);
  return { from, maybeSingle, rpc };
}

function pdf() {
  return new File(["%PDF-1.7\n%%EOF"], "campaign input.pdf", {
    type: "application/pdf",
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockedGetCampaignPilotById.mockResolvedValue(workspace());
  mockedValidateSecureUpload.mockResolvedValue({
    ok: true,
    kind: "PDF",
    mimeType: "application/pdf",
  });
  mockedLogAudit.mockResolvedValue(true);
});

describe("Campaign document upload service", () => {
  it("creates Phase 1 version 1 through the atomic RPC", async () => {
    const { from, rpc } = adminClient();

    const result = await uploadCampaignPilotDocument({
      campaignId: CAMPAIGN_ID,
      documentSlug: "client-brief",
      profileId: ACTOR_ID,
      actorRole: "PLATFORM_OWNER",
      file: pdf(),
    });

    expect(mockedValidateSecureUpload).toHaveBeenCalledWith(
      expect.objectContaining({ allowedKinds: ["PDF"] }),
    );
    const rpcArguments = rpc.mock.calls[0]?.[1] as {
      p_file_id: string;
      p_version_id: string;
      p_storage_path: string;
    };
    expect(mockedUploadPrivateFile).toHaveBeenCalledWith(
      expect.objectContaining({
        storagePath: `${BRAND_ID}/${rpcArguments.p_file_id}/campaign-input.pdf`,
        mimeType: "application/pdf",
      }),
    );
    expect(rpc).toHaveBeenCalledWith(
      "attach_campaign_pilot_document_version_atomic",
      expect.objectContaining({
        p_campaign_pilot_id: CAMPAIGN_ID,
        p_document_id: "document-1",
        p_expected_current_version_id: null,
        p_uploaded_by: ACTOR_ID,
        p_file_id: rpcArguments.p_file_id,
        p_version_id: rpcArguments.p_version_id,
        p_original_name: "campaign input.pdf",
        p_mime_type: "application/pdf",
      }),
    );
    expect(from).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      versionNumber: 1,
      reviewStatus: "NOT_REQUIRED",
      replacedVersionId: null,
    });
  });

  it("replaces the current PDF with immutable version 2 and stales the latest READY build", async () => {
    mockedGetCampaignPilotById.mockResolvedValue(
      workspace({ currentVersion: true }),
    );
    const { rpc } = adminClient({
      rpcData: [
        attachedRow({
          versionNumber: 2,
          replacedVersionId: EXISTING_VERSION_ID,
          staleBrainBuildId: "brain-ready-2",
        }),
      ],
    });

    const result = await uploadCampaignPilotDocument({
      campaignId: CAMPAIGN_ID,
      documentSlug: "client-brief",
      profileId: ACTOR_ID,
      actorRole: "PLATFORM_OWNER",
      expectedCurrentVersionId: EXISTING_VERSION_ID,
      file: pdf(),
    });

    expect(rpc).toHaveBeenCalledWith(
      "attach_campaign_pilot_document_version_atomic",
      expect.objectContaining({
        p_expected_current_version_id: EXISTING_VERSION_ID,
      }),
    );
    expect(result).toMatchObject({
      versionNumber: 2,
      reviewStatus: "NOT_REQUIRED",
      replacedVersionId: EXISTING_VERSION_ID,
      staleBrainBuildId: "brain-ready-2",
    });
    expect(mockedRemovePrivateFileOrQueue).not.toHaveBeenCalled();
    expect(mockedLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        after: expect.objectContaining({
          version_number: 2,
          replaced_document_version_id: EXISTING_VERSION_ID,
          stale_brain_build_id: "brain-ready-2",
        }),
      }),
    );
  });

  it("starts every new Phase 2 current version in DRAFT", async () => {
    mockedGetCampaignPilotById.mockResolvedValue(
      workspace({ approvalRequired: true, currentVersion: true }),
    );
    const { rpc } = adminClient({
      rpcData: [
        attachedRow({
          versionNumber: 2,
          reviewStatus: "DRAFT",
          replacedVersionId: EXISTING_VERSION_ID,
        }),
      ],
    });

    const result = await uploadCampaignPilotDocument({
      campaignId: CAMPAIGN_ID,
      documentSlug: "campaign-strategy",
      profileId: ACTOR_ID,
      actorRole: "PLATFORM_OWNER",
      expectedCurrentVersionId: EXISTING_VERSION_ID,
      file: pdf(),
    });

    expect(rpc).toHaveBeenCalledWith(
      "attach_campaign_pilot_document_version_atomic",
      expect.objectContaining({
        p_expected_current_version_id: EXISTING_VERSION_ID,
      }),
    );
    expect(result.reviewStatus).toBe("DRAFT");
  });

  it("rejects invalid PDFs before writing Storage or Postgres", async () => {
    mockedValidateSecureUpload.mockResolvedValue({
      ok: false,
      message: "File extension, content type, or file signature is invalid.",
    });
    const { rpc } = adminClient();

    await expect(
      uploadCampaignPilotDocument({
        campaignId: CAMPAIGN_ID,
        documentSlug: "client-brief",
        profileId: ACTOR_ID,
        actorRole: "PLATFORM_OWNER",
        file: pdf(),
      }),
    ).rejects.toMatchObject({
      code: "campaign_document_upload",
      message: "File extension, content type, or file signature is invalid.",
    });
    expect(mockedUploadPrivateFile).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("fails Campaign scope verification before accepting file metadata", async () => {
    const scopedWorkspace = workspace() as unknown as {
      documents: unknown[];
    };
    scopedWorkspace.documents = [];
    mockedGetCampaignPilotById.mockResolvedValue(scopedWorkspace as never);
    const { rpc } = adminClient();

    await expect(
      uploadCampaignPilotDocument({
        campaignId: CAMPAIGN_ID,
        documentSlug: "client-brief",
        profileId: ACTOR_ID,
        actorRole: "PLATFORM_OWNER",
        file: pdf(),
      }),
    ).rejects.toMatchObject({
      code: "campaign_document_upload",
      message: "Campaign document could not be found.",
    });
    expect(mockedValidateSecureUpload).not.toHaveBeenCalled();
    expect(mockedUploadPrivateFile).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects a stale page version before uploading a new Storage object", async () => {
    mockedGetCampaignPilotById.mockResolvedValue(
      workspace({ currentVersion: true }),
    );
    const { rpc } = adminClient();

    await expect(
      uploadCampaignPilotDocument({
        campaignId: CAMPAIGN_ID,
        documentSlug: "client-brief",
        profileId: ACTOR_ID,
        actorRole: "PLATFORM_OWNER",
        expectedCurrentVersionId: STALE_VERSION_ID,
        file: pdf(),
      }),
    ).rejects.toMatchObject({
      code: "campaign_document_upload",
      message: "This Campaign document changed. Refresh the page and try again.",
    });
    expect(mockedValidateSecureUpload).not.toHaveBeenCalled();
    expect(mockedUploadPrivateFile).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("removes only the new private object after a confirmed RPC rollback", async () => {
    adminClient({
      rpcData: null,
      rpcError: { code: "23505", message: "atomic attach failed" },
    });

    await expect(
      uploadCampaignPilotDocument({
        campaignId: CAMPAIGN_ID,
        documentSlug: "client-brief",
        profileId: ACTOR_ID,
        actorRole: "PLATFORM_OWNER",
        file: pdf(),
      }),
    ).rejects.toMatchObject({ code: "23505" });
    const rollback = mockedRemovePrivateFileOrQueue.mock.calls[0]?.[0];
    expect(rollback).toMatchObject({ reason: "UPLOAD_ROLLBACK" });
    expect(rollback?.storagePath).toBe(
      `${BRAND_ID}/${rollback.fileId}/campaign-input.pdf`,
    );
    expect(mockedProcessPendingStorageCleanups).toHaveBeenCalledWith(
      rollback?.fileId,
      1,
    );
  });

  it("preserves Storage when an errored RPC response is verified as committed", async () => {
    adminClient({
      rpcData: null,
      rpcError: { code: "57014", message: "response interrupted" },
      committedVersion: {
        id: VERSION_ID,
        file_id: FILE_ID,
        version_number: 2,
        review_status: "NOT_REQUIRED",
      },
    });

    await expect(
      uploadCampaignPilotDocument({
        campaignId: CAMPAIGN_ID,
        documentSlug: "client-brief",
        profileId: ACTOR_ID,
        actorRole: "PLATFORM_OWNER",
        file: pdf(),
      }),
    ).resolves.toMatchObject({ versionNumber: 2 });
    expect(mockedRemovePrivateFileOrQueue).not.toHaveBeenCalled();
  });

  it("fails closed on a stale replacement and cleans the rejected new object", async () => {
    adminClient({
      rpcData: null,
      rpcError: { code: "40001", message: "stale current version" },
    });

    await expect(
      uploadCampaignPilotDocument({
        campaignId: CAMPAIGN_ID,
        documentSlug: "client-brief",
        profileId: ACTOR_ID,
        actorRole: "PLATFORM_OWNER",
        file: pdf(),
      }),
    ).rejects.toMatchObject({
      code: "campaign_document_upload",
      message: "This Campaign document changed. Refresh the page and try again.",
    });
    expect(mockedRemovePrivateFileOrQueue).toHaveBeenCalledTimes(1);
  });

  it("does not delete Storage when commit verification itself is unavailable", async () => {
    adminClient({
      rpcData: null,
      rpcError: { code: "57014", message: "response interrupted" },
      verificationError: { message: "verification unavailable" },
    });

    await expect(
      uploadCampaignPilotDocument({
        campaignId: CAMPAIGN_ID,
        documentSlug: "client-brief",
        profileId: ACTOR_ID,
        actorRole: "PLATFORM_OWNER",
        file: pdf(),
      }),
    ).rejects.toMatchObject({ code: "57014" });
    expect(mockedRemovePrivateFileOrQueue).not.toHaveBeenCalled();
  });
});
