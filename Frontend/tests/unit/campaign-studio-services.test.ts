import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(),
}));
vi.mock("@/features/documents/storage", () => ({
  createPrivateFileSignedDownloadUrl: vi.fn(),
  createPrivateFileSignedInlineUrl: vi.fn(),
}));

import {
  createCampaignPilot,
  deleteCampaignPilot,
  getCampaignPilotById,
  getCampaignPilotDocumentBySlug,
  listCampaignPilots,
} from "@/features/admin/campaign-studio/services";
import { campaignPilotDocumentSlots } from "@/features/admin/campaign-studio/types";
import {
  createPrivateFileSignedDownloadUrl,
  createPrivateFileSignedInlineUrl,
} from "@/features/documents/storage";
import { createAdminClient } from "@/lib/supabase/admin";

const mockedCreateAdminClient = vi.mocked(createAdminClient);
const mockedCreateSignedDownloadUrl = vi.mocked(
  createPrivateFileSignedDownloadUrl,
);
const mockedCreateSignedInlineUrl = vi.mocked(
  createPrivateFileSignedInlineUrl,
);

const BRAND_ID = "11111111-1111-4111-8111-111111111111";
const ACTOR_ID = "22222222-2222-4222-8222-222222222222";
const CAMPAIGN_ID = "33333333-3333-4333-8333-333333333333";

function builder(result: { data: unknown; error: unknown }) {
  const query: Record<string, unknown> = {
    select: vi.fn(() => query),
    order: vi.fn(() => query),
    limit: vi.fn(() => query),
    in: vi.fn(() => query),
    eq: vi.fn(() => query),
    maybeSingle: vi.fn(() => Promise.resolve(result)),
    then: (
      onFulfilled: (value: unknown) => unknown,
      onRejected?: (reason: unknown) => unknown,
    ) => Promise.resolve(result).then(onFulfilled, onRejected),
  };
  return query;
}

function documentRows() {
  return campaignPilotDocumentSlots.map((slot, index) => ({
    id: `document-${index + 1}`,
    campaign_pilot_id: CAMPAIGN_ID,
    document_type: slot.type,
  }));
}

beforeEach(() => {
  vi.clearAllMocks();
  mockedCreateSignedDownloadUrl.mockResolvedValue(
    "https://storage.test/download.pdf?token=download",
  );
  mockedCreateSignedInlineUrl.mockResolvedValue(
    "https://storage.test/inline.pdf?token=inline",
  );
});

describe("Campaign Pilot service", () => {
  it("keeps the Campaign list server-scoped and verifies Brand labels", async () => {
    const campaignQuery = builder({
      data: [
        {
          id: CAMPAIGN_ID,
          brand_id: BRAND_ID,
          name: "Launch Campaign",
          description: "A focused Pilot.",
          lifecycle_status: "DRAFT",
          created_by: ACTOR_ID,
          created_at: "2026-07-29T08:00:00.000Z",
          updated_at: "2026-07-30T09:30:00.000Z",
        },
      ],
      error: null,
    });
    const brandQuery = builder({
      data: [{ id: BRAND_ID, name: "Bextudio" }],
      error: null,
    });
    const documentsQuery = builder({ data: documentRows(), error: null });
    const versionsQuery = builder({
      data: [
        {
          id: "version-1",
          document_id: "document-1",
          file_id: "file-1",
          version_number: 1,
          review_status: "DRAFT",
        },
      ],
      error: null,
    });
    const from = vi.fn((table: string) => {
      if (table === "campaign_pilots") return campaignQuery;
      if (table === "brands") return brandQuery;
      if (table === "campaign_pilot_documents") return documentsQuery;
      if (table === "campaign_pilot_document_versions") return versionsQuery;
      throw new Error(`Unexpected table: ${table}`);
    });
    mockedCreateAdminClient.mockReturnValue({ from } as never);

    const campaigns = await listCampaignPilots();

    expect(campaigns).toHaveLength(1);
    expect(campaigns[0]).toMatchObject({
      id: CAMPAIGN_ID,
      brand: { id: BRAND_ID, name: "Bextudio" },
      createdBy: ACTOR_ID,
      updatedAt: "2026-07-30T09:30:00.000Z",
      progress: {
        uploaded: 1,
        total: 5,
        phaseOneUploaded: 1,
        phaseOneTotal: 3,
        phaseTwoUploaded: 0,
        phaseTwoTotal: 2,
      },
    });
    expect(from).toHaveBeenCalledWith("campaign_pilots");
    expect(from).toHaveBeenCalledWith("brands");
    expect(versionsQuery.eq).toHaveBeenCalledWith("is_current", true);
  });

  it("rejects a Campaign whose Brand relationship cannot be verified", async () => {
    const from = vi.fn((table: string) => {
      if (table === "campaign_pilots") {
        return builder({
          data: [
            {
              id: CAMPAIGN_ID,
              brand_id: BRAND_ID,
              name: "Launch Campaign",
              description: null,
              lifecycle_status: "DRAFT",
              created_by: ACTOR_ID,
              created_at: "2026-07-29T08:00:00.000Z",
              updated_at: "2026-07-30T09:30:00.000Z",
            },
          ],
          error: null,
        });
      }
      if (table === "brands") return builder({ data: [], error: null });
      if (table === "campaign_pilot_documents") {
        return builder({ data: documentRows(), error: null });
      }
      if (table === "campaign_pilot_document_versions") {
        return builder({ data: [], error: null });
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    mockedCreateAdminClient.mockReturnValue({ from } as never);

    await expect(listCampaignPilots()).rejects.toMatchObject({
      code: "CAMPAIGN_BRAND_MISSING",
    });
  });

  it("returns null for an unknown Campaign ID before exposing workspace data", async () => {
    const campaignQuery = builder({ data: null, error: null });
    mockedCreateAdminClient.mockReturnValue({
      from: vi.fn(() => campaignQuery),
    } as never);

    await expect(getCampaignPilotById(CAMPAIGN_ID)).resolves.toBeNull();
    await expect(getCampaignPilotById("not-a-uuid")).resolves.toBeNull();
  });

  it("treats a human-confirmed Proposal Moodboard as ready regardless of evaluator result", async () => {
    const campaignQuery = builder({
      data: {
        id: CAMPAIGN_ID,
        brand_id: BRAND_ID,
        name: "Launch Campaign",
        description: null,
        lifecycle_status: "DRAFT",
        created_by: ACTOR_ID,
        created_at: "2026-07-29T08:00:00.000Z",
        updated_at: "2026-08-01T10:00:00.000Z",
      },
      error: null,
    });
    const brandQuery = builder({
      data: { id: BRAND_ID, name: "Bextudio" },
      error: null,
    });
    const documentsQuery = builder({ data: documentRows(), error: null });
    const currentVersionsQuery = builder({
      data: documentRows().map((document, index) => ({
        id: `version-${index + 1}`,
        document_id: document.id,
        file_id: `file-${index + 1}`,
        version_number: 1,
        review_status: "APPROVED",
      })),
      error: null,
    });
    const brainBuildQuery = builder({ data: [{ id: "brain-build-1", build_number: 1, status: "READY", started_at: null, completed_at: null, created_at: "2026-08-01T10:00:00.000Z", updated_at: "2026-08-01T10:00:00.000Z" }], error: null });
    const moodboardQuery = builder({ data: [{ id: "moodboard-1" }], error: null });
    const approvedKnowledgeQuery = builder({
      data: ["visual-development", "key-visual-image-knowledge", "moodboard-image-knowledge"].map((artifact_key) => ({ brain_build_id: "brain-build-1", artifact_key, openai_file_id: `file-${artifact_key}`, vector_store_file_id: `vs-${artifact_key}` })),
      error: null,
    });
    const from = vi.fn((table: string) => {
      if (table === "campaign_pilots") return campaignQuery;
      if (table === "brands") return brandQuery;
      if (table === "campaign_pilot_documents") return documentsQuery;
      if (table === "campaign_pilot_document_versions") {
        return currentVersionsQuery;
      }
      if (table === "campaign_pilot_brain_builds") return brainBuildQuery;
      if (table === "campaign_key_visual_moodboards") return moodboardQuery;
      if (table === "campaign_approved_knowledge_artifacts") return approvedKnowledgeQuery;
      throw new Error(`Unexpected table: ${table}`);
    });
    mockedCreateAdminClient.mockReturnValue({ from } as never);

    await expect(getCampaignPilotById(CAMPAIGN_ID)).resolves.toMatchObject({
      proposalBuilderReady: true,
    });
    expect(moodboardQuery.eq).toHaveBeenCalledWith(
      "status",
      "READY_FOR_PROPOSAL",
    );
    expect(moodboardQuery.eq).not.toHaveBeenCalledWith(
      "evaluation_state",
      "ALIGNED",
    );
  });

  it("loads signed current-file actions and immutable version history newest first", async () => {
    const campaignQuery = builder({
      data: {
        id: CAMPAIGN_ID,
        brand_id: BRAND_ID,
        name: "Launch Campaign",
        description: null,
        lifecycle_status: "DRAFT",
        created_by: ACTOR_ID,
        created_at: "2026-07-29T08:00:00.000Z",
        updated_at: "2026-08-01T10:00:00.000Z",
      },
      error: null,
    });
    const brandQuery = builder({
      data: { id: BRAND_ID, name: "Bextudio" },
      error: null,
    });
    const documentsQuery = builder({ data: documentRows(), error: null });
    const brainBuildQuery = builder({ data: null, error: null });
    const moodboardQuery = builder({ data: [], error: null });
    const currentVersionsQuery = builder({
      data: [
        {
          id: "version-1",
          document_id: "document-1",
          file_id: "file-1",
          version_number: 1,
          review_status: "NOT_REQUIRED",
        },
      ],
      error: null,
    });
    const historyQuery = builder({
      data: [
        {
          id: "version-2",
          document_id: "document-1",
          file_id: "file-2",
          version_number: 2,
          is_current: true,
          review_status: "NOT_REQUIRED",
          uploaded_by: ACTOR_ID,
          created_at: "2026-08-01T10:00:00.000Z",
        },
        {
          id: "version-1",
          document_id: "document-1",
          file_id: "file-1",
          version_number: 1,
          is_current: false,
          review_status: "NOT_REQUIRED",
          uploaded_by: ACTOR_ID,
          created_at: "2026-07-31T09:00:00.000Z",
        },
      ],
      error: null,
    });
    const filesQuery = builder({
      data: [
        {
          id: "file-2",
          storage_path: `${BRAND_ID}/file-2/client-brief-v2.pdf`,
          original_name: "client-brief-v2.pdf",
          size_bytes: "2048",
        },
        {
          id: "file-1",
          storage_path: `${BRAND_ID}/file-1/client-brief-v1.pdf`,
          original_name: "client-brief-v1.pdf",
          size_bytes: 1024,
        },
      ],
      error: null,
    });
    const uploadersQuery = builder({
      data: [
        {
          id: ACTOR_ID,
          full_name: "Campaign Owner",
          email: "owner@example.com",
        },
      ],
      error: null,
    });
    let versionsCall = 0;
    const from = vi.fn((table: string) => {
      if (table === "campaign_pilots") return campaignQuery;
      if (table === "brands") return brandQuery;
      if (table === "campaign_pilot_documents") return documentsQuery;
      if (table === "campaign_pilot_brain_builds") return brainBuildQuery;
      if (table === "campaign_pilot_document_versions") {
        versionsCall += 1;
        return versionsCall === 1 ? currentVersionsQuery : historyQuery;
      }
      if (table === "files") return filesQuery;
      if (table === "users_profile") return uploadersQuery;
      if (table === "campaign_key_visual_moodboards") return moodboardQuery;
      if (table === "campaign_approved_knowledge_artifacts") return builder({ data: [], error: null });
      throw new Error(`Unexpected table: ${table}`);
    });
    mockedCreateAdminClient.mockReturnValue({ from } as never);

    const result = await getCampaignPilotDocumentBySlug(
      CAMPAIGN_ID,
      "client-brief",
    );

    expect(result).toMatchObject({
      fileName: "client-brief-v2.pdf",
      signedUrl: "https://storage.test/download.pdf?token=download",
      inlineUrl: "https://storage.test/inline.pdf?token=inline",
      document: {
        currentVersion: {
          id: "version-2",
          fileId: "file-2",
          versionNumber: 2,
        },
      },
      versionHistory: [
        {
          id: "version-2",
          versionNumber: 2,
          isCurrent: true,
          fileName: "client-brief-v2.pdf",
          fileSizeBytes: 2048,
          uploadedBy: { id: ACTOR_ID, label: "Campaign Owner" },
        },
        {
          id: "version-1",
          versionNumber: 1,
          isCurrent: false,
          fileName: "client-brief-v1.pdf",
        },
      ],
    });
    expect(result?.workspace.progress.uploaded).toBe(1);
    expect(mockedCreateSignedDownloadUrl).toHaveBeenCalledWith({
      storagePath: `${BRAND_ID}/file-2/client-brief-v2.pdf`,
      downloadName: "client-brief-v2.pdf",
    });
    expect(mockedCreateSignedInlineUrl).toHaveBeenCalledWith({
      storagePath: `${BRAND_ID}/file-2/client-brief-v2.pdf`,
    });
  });

  it("creates through one atomic RPC with the server-derived actor", async () => {
    const brandQuery = builder({
      data: { id: BRAND_ID, name: "Bextudio" },
      error: null,
    });
    const rpc = vi.fn(() =>
      Promise.resolve({ data: CAMPAIGN_ID, error: null }),
    );
    const from = vi.fn((table: string) => {
      if (table === "brands") return brandQuery;
      throw new Error(`Unexpected table: ${table}`);
    });
    mockedCreateAdminClient.mockReturnValue({ from, rpc } as never);

    const created = await createCampaignPilot({
      brandId: BRAND_ID,
      name: "  Launch Campaign  ",
      description: "   ",
      actorProfileId: ACTOR_ID,
    });

    expect(created).toEqual({
      id: CAMPAIGN_ID,
      brand: { id: BRAND_ID, name: "Bextudio" },
      name: "Launch Campaign",
      description: null,
    });
    expect(rpc).toHaveBeenCalledWith("create_campaign_pilot_atomic", {
      p_brand_id: BRAND_ID,
      p_name: "Launch Campaign",
      p_description: null,
      p_created_by: ACTOR_ID,
    });
    expect(from).not.toHaveBeenCalledWith("campaign_pilots");
    expect(from).not.toHaveBeenCalledWith("campaign_pilot_documents");
  });

  it("rejects a missing Brand before invoking Campaign creation", async () => {
    const brandQuery = builder({ data: null, error: null });
    const rpc = vi.fn();
    mockedCreateAdminClient.mockReturnValue({
      from: vi.fn(() => brandQuery),
      rpc,
    } as never);

    await expect(
      createCampaignPilot({
        brandId: BRAND_ID,
        name: "Launch Campaign",
        description: null,
        actorProfileId: ACTOR_ID,
      }),
    ).rejects.toMatchObject({
      code: "CAMPAIGN_BRAND_NOT_FOUND",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects a blank Campaign name", async () => {
    mockedCreateAdminClient.mockReturnValue({} as never);

    await expect(
      createCampaignPilot({
        brandId: BRAND_ID,
        name: "   ",
        description: null,
        actorProfileId: ACTOR_ID,
      }),
    ).rejects.toMatchObject({
      code: "CAMPAIGN_NAME_REQUIRED",
    });
  });

  it("surfaces an atomic slot-creation failure without a direct partial insert", async () => {
    const brandQuery = builder({
      data: { id: BRAND_ID, name: "Bextudio" },
      error: null,
    });
    const rpc = vi.fn(() =>
      Promise.resolve({
        data: null,
        error: { code: "23505", message: "slot insert failed" },
      }),
    );
    const from = vi.fn(() => brandQuery);
    mockedCreateAdminClient.mockReturnValue({ from, rpc } as never);

    await expect(
      createCampaignPilot({
        brandId: BRAND_ID,
        name: "Launch Campaign",
        description: null,
        actorProfileId: ACTOR_ID,
      }),
    ).rejects.toThrow(/Could not create Campaign Pilot/);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(from).not.toHaveBeenCalledWith("campaign_pilots");
  });

  it("deletes through the ownership-enforcing atomic RPC", async () => {
    const rpc = vi.fn(() =>
      Promise.resolve({ data: CAMPAIGN_ID, error: null }),
    );
    mockedCreateAdminClient.mockReturnValue({ rpc } as never);

    await expect(
      deleteCampaignPilot({
        campaignId: CAMPAIGN_ID,
        actorProfileId: ACTOR_ID,
      }),
    ).resolves.toBeUndefined();

    expect(rpc).toHaveBeenCalledWith("delete_campaign_pilot_atomic", {
      p_campaign_pilot_id: CAMPAIGN_ID,
      p_actor_profile_id: ACTOR_ID,
    });
  });

  it("fails closed when someone other than the creator requests deletion", async () => {
    const rpc = vi.fn(() =>
      Promise.resolve({
        data: null,
        error: { code: "42501", message: "forbidden" },
      }),
    );
    mockedCreateAdminClient.mockReturnValue({ rpc } as never);

    await expect(
      deleteCampaignPilot({
        campaignId: CAMPAIGN_ID,
        actorProfileId: ACTOR_ID,
      }),
    ).rejects.toMatchObject({
      code: "CAMPAIGN_DELETE_FORBIDDEN",
      message: "Only the person who created this Campaign can delete it.",
    });
  });
});
