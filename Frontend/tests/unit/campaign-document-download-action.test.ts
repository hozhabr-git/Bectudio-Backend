import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/features/campaign-studio/access", () => ({
  requireCampaignStudioPilotUser: vi.fn(),
}));
vi.mock("@/features/campaign-studio/document-download-service", () => ({
  createCampaignPilotDocumentVersionDownload: vi.fn(),
  isCampaignDocumentDownloadError: vi.fn(() => false),
}));
vi.mock("@/lib/logging/server", () => ({ logServerError: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRequestRateLimit: vi.fn(),
  RATE_LIMITED_MESSAGE: "Rate limited",
}));

import { redirect } from "next/navigation";
import { downloadCampaignPilotDocumentVersionAction } from "@/features/campaign-studio/actions";
import { createCampaignPilotDocumentVersionDownload } from "@/features/campaign-studio/document-download-service";

const mockedCreateDownload = vi.mocked(
  createCampaignPilotDocumentVersionDownload,
);
const mockedRedirect = vi.mocked(redirect);

function formData() {
  const data = new FormData();
  data.set("campaign_id", "33333333-3333-4333-8333-333333333333");
  data.set("document_slug", "client-brief");
  data.set("version_id", "55555555-5555-4555-8555-555555555555");
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Campaign document version download action", () => {
  it("redirects only after the server resolves the requested version download", async () => {
    mockedCreateDownload.mockResolvedValue({
      downloadUrl: "https://signed.test/version-2",
    });

    await downloadCampaignPilotDocumentVersionAction(
      { status: "idle", message: "" },
      formData(),
    );

    expect(mockedCreateDownload).toHaveBeenCalledWith({
      campaignId: "33333333-3333-4333-8333-333333333333",
      documentSlug: "client-brief",
      versionId: "55555555-5555-4555-8555-555555555555",
    });
    expect(mockedRedirect).toHaveBeenCalledWith("https://signed.test/version-2");
  });

  it("returns the sanitized download failure message without provider details", async () => {
    mockedCreateDownload.mockRejectedValue(
      new Error("bextudio-files/private/history/client-brief-v1.pdf"),
    );

    await expect(
      downloadCampaignPilotDocumentVersionAction(
        { status: "idle", message: "" },
        formData(),
      ),
    ).resolves.toEqual({
      status: "error",
      message: "We couldn\u2019t download this version. Try again.",
    });
    expect(mockedRedirect).not.toHaveBeenCalled();
  });
});
