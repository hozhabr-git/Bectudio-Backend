import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/admin/campaign-studio/services", () => ({
  getCampaignPilotById: vi.fn(),
}));
vi.mock("@/features/campaign-studio/access", () => ({
  requireCampaignStudioPilotUser: vi.fn(),
}));
vi.mock("@/features/documents/storage", () => ({
  createPrivateFileSignedDownloadUrl: vi.fn(),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(),
}));

import { getCampaignPilotById } from "@/features/admin/campaign-studio/services";
import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
import { createCampaignPilotDocumentVersionDownload } from "@/features/campaign-studio/document-download-service";
import { createPrivateFileSignedDownloadUrl } from "@/features/documents/storage";
import { createAdminClient } from "@/lib/supabase/admin";

const CAMPAIGN_ID = "33333333-3333-4333-8333-333333333333";
const DOCUMENT_ID = "44444444-4444-4444-8444-444444444444";
const VERSION_2_ID = "55555555-5555-4555-8555-555555555555";
const VERSION_1_ID = "66666666-6666-4666-8666-666666666666";
const FILE_2_ID = "77777777-7777-4777-8777-777777777777";
const FILE_1_ID = "88888888-8888-4888-8888-888888888888";

const mockedGetCampaignPilotById = vi.mocked(getCampaignPilotById);
const mockedRequireCampaignStudioPilotUser = vi.mocked(
  requireCampaignStudioPilotUser,
);
const mockedCreateSignedDownloadUrl = vi.mocked(
  createPrivateFileSignedDownloadUrl,
);
const mockedCreateAdminClient = vi.mocked(createAdminClient);

function query(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    maybeSingle: vi.fn(() => Promise.resolve(result)),
  };
  return chain;
}

function campaignWorkspace() {
  return {
    campaign: { id: CAMPAIGN_ID },
    documents: [{ id: DOCUMENT_ID, slug: "client-brief" }],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockedRequireCampaignStudioPilotUser.mockResolvedValue({} as never);
  mockedGetCampaignPilotById.mockResolvedValue(campaignWorkspace() as never);
});

describe("Campaign document version downloads", () => {
  it("creates distinct server-side signed downloads for the requested current and historical versions", async () => {
    const versionQueries = [
      query({
        data: {
          id: VERSION_2_ID,
          document_id: DOCUMENT_ID,
          file_id: FILE_2_ID,
        },
        error: null,
      }),
      query({
        data: {
          id: VERSION_1_ID,
          document_id: DOCUMENT_ID,
          file_id: FILE_1_ID,
        },
        error: null,
      }),
    ];
    const fileQueries = [
      query({
        data: {
          id: FILE_2_ID,
          storage_path: "private/current/client-brief-v2.pdf",
          original_name: "client-brief-v2.pdf",
        },
        error: null,
      }),
      query({
        data: {
          id: FILE_1_ID,
          storage_path: "private/history/client-brief-v1.pdf",
          original_name: "client-brief-v1.pdf",
        },
        error: null,
      }),
    ];
    mockedCreateAdminClient.mockReturnValue({
      from: vi.fn((table: string) =>
        table === "campaign_pilot_document_versions"
          ? versionQueries.shift()
          : fileQueries.shift(),
      ),
    } as never);
    mockedCreateSignedDownloadUrl
      .mockResolvedValueOnce("https://signed.test/current")
      .mockResolvedValueOnce("https://signed.test/history");

    await expect(
      createCampaignPilotDocumentVersionDownload({
        campaignId: CAMPAIGN_ID,
        documentSlug: "client-brief",
        versionId: VERSION_2_ID,
      }),
    ).resolves.toEqual({ downloadUrl: "https://signed.test/current" });
    await expect(
      createCampaignPilotDocumentVersionDownload({
        campaignId: CAMPAIGN_ID,
        documentSlug: "client-brief",
        versionId: VERSION_1_ID,
      }),
    ).resolves.toEqual({ downloadUrl: "https://signed.test/history" });

    expect(mockedCreateSignedDownloadUrl).toHaveBeenNthCalledWith(1, {
      storagePath: "private/current/client-brief-v2.pdf",
      downloadName: "client-brief-v2.pdf",
    });
    expect(mockedCreateSignedDownloadUrl).toHaveBeenNthCalledWith(2, {
      storagePath: "private/history/client-brief-v1.pdf",
      downloadName: "client-brief-v1.pdf",
    });
  });

  it("rejects forged version and file relationships before a signed URL is created", async () => {
    const versionQuery = query({ data: null, error: null });
    mockedCreateAdminClient.mockReturnValue({
      from: vi.fn(() => versionQuery),
    } as never);

    await expect(
      createCampaignPilotDocumentVersionDownload({
        campaignId: CAMPAIGN_ID,
        documentSlug: "client-brief",
        versionId: VERSION_1_ID,
      }),
    ).rejects.toMatchObject({ code: "campaign_document_download" });
    expect(mockedCreateSignedDownloadUrl).not.toHaveBeenCalled();

    const mismatchedVersionQuery = query({
      data: {
        id: VERSION_1_ID,
        document_id: DOCUMENT_ID,
        file_id: FILE_1_ID,
      },
      error: null,
    });
    const mismatchedFileQuery = query({
      data: {
        id: FILE_2_ID,
        storage_path: "private/forged.pdf",
        original_name: "forged.pdf",
      },
      error: null,
    });
    mockedCreateAdminClient.mockReturnValue({
      from: vi.fn((table: string) =>
        table === "campaign_pilot_document_versions"
          ? mismatchedVersionQuery
          : mismatchedFileQuery,
      ),
    } as never);

    await expect(
      createCampaignPilotDocumentVersionDownload({
        campaignId: CAMPAIGN_ID,
        documentSlug: "client-brief",
        versionId: VERSION_1_ID,
      }),
    ).rejects.toMatchObject({ code: "campaign_document_download" });
    expect(mockedCreateSignedDownloadUrl).not.toHaveBeenCalled();
  });

  it("rejects forged Campaign and document relationships before querying a file", async () => {
    mockedGetCampaignPilotById.mockResolvedValueOnce(null);

    await expect(
      createCampaignPilotDocumentVersionDownload({
        campaignId: CAMPAIGN_ID,
        documentSlug: "client-brief",
        versionId: VERSION_1_ID,
      }),
    ).rejects.toMatchObject({ code: "campaign_document_download" });
    expect(mockedCreateAdminClient).not.toHaveBeenCalled();

    mockedGetCampaignPilotById.mockResolvedValueOnce({
      campaign: { id: CAMPAIGN_ID },
      documents: [],
    } as never);

    await expect(
      createCampaignPilotDocumentVersionDownload({
        campaignId: CAMPAIGN_ID,
        documentSlug: "client-brief",
        versionId: VERSION_1_ID,
      }),
    ).rejects.toMatchObject({ code: "campaign_document_download" });
    expect(mockedCreateAdminClient).not.toHaveBeenCalled();
    expect(mockedCreateSignedDownloadUrl).not.toHaveBeenCalled();
  });

  it("rejects an unauthorized user before resolving Campaign, version, or file data", async () => {
    mockedRequireCampaignStudioPilotUser.mockRejectedValue(
      new Error("Not authorized"),
    );

    await expect(
      createCampaignPilotDocumentVersionDownload({
        campaignId: CAMPAIGN_ID,
        documentSlug: "client-brief",
        versionId: VERSION_1_ID,
      }),
    ).rejects.toThrow("Not authorized");
    expect(mockedGetCampaignPilotById).not.toHaveBeenCalled();
    expect(mockedCreateAdminClient).not.toHaveBeenCalled();
    expect(mockedCreateSignedDownloadUrl).not.toHaveBeenCalled();
  });
});
