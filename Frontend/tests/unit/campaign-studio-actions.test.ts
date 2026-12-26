import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
}));
vi.mock("@/features/campaign-studio/access", () => ({
  requireCampaignStudioPilotUser: vi.fn(),
}));
vi.mock("@/features/admin/campaign-studio/services", () => ({
  createCampaignPilot: vi.fn(),
  deleteCampaignPilot: vi.fn(),
}));
vi.mock("@/features/campaign-studio/document-upload-service", () => ({
  isCampaignDocumentUploadError: vi.fn(() => false),
  uploadCampaignPilotDocument: vi.fn(),
}));
vi.mock("@/lib/logging/server", () => ({
  logServerError: vi.fn(),
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRequestRateLimit: vi.fn(),
  RATE_LIMITED_MESSAGE: "Too many attempts. Please try again later.",
}));

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  createCampaignPilot,
  deleteCampaignPilot,
} from "@/features/admin/campaign-studio/services";
import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
import {
  createCampaignPilotAction,
  deleteCampaignPilotAction,
  uploadCampaignPilotDocumentAction,
} from "@/features/campaign-studio/actions";
import {
  isCampaignDocumentUploadError,
  uploadCampaignPilotDocument,
} from "@/features/campaign-studio/document-upload-service";
import { DomainError } from "@/lib/errors";
import { checkRequestRateLimit } from "@/lib/rate-limit";

const mockedCreateCampaignPilot = vi.mocked(createCampaignPilot);
const mockedDeleteCampaignPilot = vi.mocked(deleteCampaignPilot);
const mockedRequireCampaignStudioPilotUser = vi.mocked(
  requireCampaignStudioPilotUser,
);
const mockedRevalidatePath = vi.mocked(revalidatePath);
const mockedRedirect = vi.mocked(redirect);
const mockedUploadCampaignPilotDocument = vi.mocked(
  uploadCampaignPilotDocument,
);
const mockedIsCampaignDocumentUploadError = vi.mocked(
  isCampaignDocumentUploadError,
);
const mockedCheckRequestRateLimit = vi.mocked(checkRequestRateLimit);

const BRAND_ID = "11111111-1111-4111-8111-111111111111";
const ACTOR_ID = "22222222-2222-4222-8222-222222222222";
const CAMPAIGN_ID = "33333333-3333-4333-8333-333333333333";

beforeEach(() => {
  vi.clearAllMocks();
  mockedRequireCampaignStudioPilotUser.mockResolvedValue({
    user: { id: "auth-owner", email: "owner@example.com" },
    profile: {
      id: ACTOR_ID,
      auth_user_id: "auth-owner",
      email: "owner@example.com",
      full_name: null,
      global_role: "PLATFORM_OWNER",
    },
  } as never);
  mockedCheckRequestRateLimit.mockResolvedValue({ allowed: true } as never);
  mockedIsCampaignDocumentUploadError.mockReturnValue(false);
});

describe("createCampaignPilotAction", () => {
  it("requires PLATFORM_OWNER again and derives actor identity server-side", async () => {
    mockedCreateCampaignPilot.mockResolvedValue({
      id: CAMPAIGN_ID,
      brand: { id: BRAND_ID, name: "Bextudio" },
      name: "Launch Campaign",
      description: "Pilot description",
    });
    const formData = new FormData();
    formData.set("brand_id", BRAND_ID);
    formData.set("campaign_name", "  Launch Campaign  ");
    formData.set("description", "  Pilot description  ");
    formData.set("actor_profile_id", "browser-supplied-actor");

    await createCampaignPilotAction(
      { status: "idle", message: "" },
      formData,
    );

    expect(mockedRequireCampaignStudioPilotUser).toHaveBeenCalledWith(
      "/campaign-studio",
    );
    expect(mockedCreateCampaignPilot).toHaveBeenCalledWith({
      brandId: BRAND_ID,
      name: "Launch Campaign",
      description: "Pilot description",
      actorProfileId: ACTOR_ID,
    });
    expect(mockedRevalidatePath).toHaveBeenCalledWith(
      "/campaign-studio",
    );
    expect(mockedRedirect).toHaveBeenCalledWith(
      `/campaign-studio/${CAMPAIGN_ID}`,
    );
  });

  it("accepts only Client Brand, Campaign Name, and optional Description", async () => {
    mockedCreateCampaignPilot.mockResolvedValue({
      id: CAMPAIGN_ID,
      brand: { id: BRAND_ID, name: "Bextudio" },
      name: "Launch Campaign",
      description: null,
    });
    const formData = new FormData();
    formData.set("brand_id", BRAND_ID);
    formData.set("campaign_name", "Launch Campaign");
    formData.set("description", "   ");
    formData.set("start_date", "2026-08-01");
    formData.set("end_date", "2026-09-01");

    await createCampaignPilotAction(
      { status: "idle", message: "" },
      formData,
    );

    expect(mockedCreateCampaignPilot).toHaveBeenCalledWith({
      brandId: BRAND_ID,
      name: "Launch Campaign",
      description: null,
      actorProfileId: ACTOR_ID,
    });
  });

  it("rejects a blank Campaign name after authorization", async () => {
    const formData = new FormData();
    formData.set("brand_id", BRAND_ID);
    formData.set("campaign_name", "   ");

    await expect(
      createCampaignPilotAction(
        { status: "idle", message: "" },
        formData,
      ),
    ).resolves.toEqual({
      status: "error",
      message: "Enter the Campaign name.",
    });
    expect(mockedRequireCampaignStudioPilotUser).toHaveBeenCalledTimes(1);
    expect(mockedCreateCampaignPilot).not.toHaveBeenCalled();
  });

  it("returns a sanitized error when atomic creation fails", async () => {
    mockedCreateCampaignPilot.mockRejectedValue(
      new Error("database details must not reach the browser"),
    );
    const formData = new FormData();
    formData.set("brand_id", BRAND_ID);
    formData.set("campaign_name", "Launch Campaign");

    await expect(
      createCampaignPilotAction(
        { status: "idle", message: "" },
        formData,
      ),
    ).resolves.toEqual({
      status: "error",
      message: "Campaign could not be created. No partial Campaign was kept.",
    });
  });
});

describe("deleteCampaignPilotAction", () => {
  function deleteFormData(campaignId = CAMPAIGN_ID) {
    const formData = new FormData();
    formData.set("campaign_id", campaignId);
    formData.set("actor_profile_id", "browser-supplied-actor");
    return formData;
  }

  it("derives the actor server-side and revalidates the Campaign list", async () => {
    mockedDeleteCampaignPilot.mockResolvedValue();

    await expect(
      deleteCampaignPilotAction(deleteFormData()),
    ).resolves.toEqual({
      status: "success",
      message: "Campaign deleted.",
    });

    expect(mockedRequireCampaignStudioPilotUser).toHaveBeenCalledWith(
      "/campaign-studio",
    );
    expect(mockedDeleteCampaignPilot).toHaveBeenCalledWith({
      campaignId: CAMPAIGN_ID,
      actorProfileId: ACTOR_ID,
    });
    expect(mockedRevalidatePath).toHaveBeenCalledWith("/campaign-studio");
  });

  it("rejects invalid IDs before invoking deletion", async () => {
    await expect(
      deleteCampaignPilotAction(deleteFormData("not-a-campaign-id")),
    ).resolves.toEqual({
      status: "error",
      message: "Campaign deletion could not be verified.",
    });
    expect(mockedDeleteCampaignPilot).not.toHaveBeenCalled();
  });

  it("returns safe feedback when the actor is not the creator", async () => {
    mockedDeleteCampaignPilot.mockRejectedValue(
      new DomainError(
        "CAMPAIGN_DELETE_FORBIDDEN",
        "Only the person who created this Campaign can delete it.",
      ),
    );

    await expect(
      deleteCampaignPilotAction(deleteFormData()),
    ).resolves.toEqual({
      status: "error",
      message: "Only the person who created this Campaign can delete it.",
    });
    expect(mockedRevalidatePath).not.toHaveBeenCalled();
  });
});

describe("uploadCampaignPilotDocumentAction", () => {
  function uploadFormData() {
    const formData = new FormData();
    formData.set("campaign_id", CAMPAIGN_ID);
    formData.set("document_slug", "client-brief");
    formData.set("expected_current_version_id", "");
    formData.set(
      "file",
      new File(["%PDF-1.7\n%%EOF"], "client-brief.pdf", {
        type: "application/pdf",
      }),
    );
    return formData;
  }

  it("authorizes the exact user-facing step and derives the actor server-side", async () => {
    await uploadCampaignPilotDocumentAction(
      { status: "idle", message: "" },
      uploadFormData(),
    );

    const documentPath =
      `/campaign-studio/${CAMPAIGN_ID}/documents/client-brief`;
    expect(mockedRequireCampaignStudioPilotUser).toHaveBeenCalledWith(
      documentPath,
    );
    expect(mockedCheckRequestRateLimit).toHaveBeenCalledWith({
      bucket: "file.upload",
      identifiers: [ACTOR_ID, CAMPAIGN_ID, "client-brief"],
      limit: 20,
      windowSeconds: 60 * 60,
    });
    expect(mockedUploadCampaignPilotDocument).toHaveBeenCalledWith(
      expect.objectContaining({
        campaignId: CAMPAIGN_ID,
        documentSlug: "client-brief",
        profileId: ACTOR_ID,
        actorRole: "PLATFORM_OWNER",
        expectedCurrentVersionId: null,
      }),
    );
    expect(mockedRevalidatePath).toHaveBeenCalledWith("/campaign-studio");
    expect(mockedRevalidatePath).toHaveBeenCalledWith(
      `/campaign-studio/${CAMPAIGN_ID}`,
    );
    expect(mockedRevalidatePath).toHaveBeenCalledWith(documentPath);
    expect(mockedRedirect).toHaveBeenCalledWith(documentPath);
  });

  it("rejects missing files before storage work", async () => {
    const formData = uploadFormData();
    formData.delete("file");

    await expect(
      uploadCampaignPilotDocumentAction(
        { status: "idle", message: "" },
        formData,
      ),
    ).resolves.toEqual({
      status: "error",
      message: "Choose a PDF file to upload.",
    });
    expect(mockedUploadCampaignPilotDocument).not.toHaveBeenCalled();
  });

  it("rejects an invalid current-version compare token", async () => {
    const formData = uploadFormData();
    formData.set("expected_current_version_id", "not-a-version-id");

    await expect(
      uploadCampaignPilotDocumentAction(
        { status: "idle", message: "" },
        formData,
      ),
    ).resolves.toEqual({
      status: "error",
      message: "Campaign document upload could not be verified.",
    });
    expect(mockedUploadCampaignPilotDocument).not.toHaveBeenCalled();
  });

  it("fails closed when the upload rate limit is unavailable", async () => {
    mockedCheckRequestRateLimit.mockResolvedValue({ allowed: false } as never);

    await expect(
      uploadCampaignPilotDocumentAction(
        { status: "idle", message: "" },
        uploadFormData(),
      ),
    ).resolves.toEqual({
      status: "error",
      message: "Too many attempts. Please try again later.",
    });
    expect(mockedUploadCampaignPilotDocument).not.toHaveBeenCalled();
  });

  it("maps expected upload errors to inline-safe feedback", async () => {
    const uploadError = new Error(
      "This Campaign document changed. Refresh the page and try again.",
    );
    mockedUploadCampaignPilotDocument.mockRejectedValue(uploadError);
    mockedIsCampaignDocumentUploadError.mockReturnValue(true);

    await expect(
      uploadCampaignPilotDocumentAction(
        { status: "idle", message: "" },
        uploadFormData(),
      ),
    ).resolves.toEqual({
      status: "error",
      message:
        "This document changed while you were viewing it. Refresh the page and try again.",
    });

    mockedUploadCampaignPilotDocument.mockRejectedValue(
      new Error("File extension, content type, or file signature is invalid."),
    );
    await expect(
      uploadCampaignPilotDocumentAction(
        { status: "idle", message: "" },
        uploadFormData(),
      ),
    ).resolves.toEqual({
      status: "error",
      message: "Choose a valid PDF file.",
    });

    mockedUploadCampaignPilotDocument.mockRejectedValue(
      new Error("File must be 10 MB or smaller."),
    );
    await expect(
      uploadCampaignPilotDocumentAction(
        { status: "idle", message: "" },
        uploadFormData(),
      ),
    ).resolves.toEqual({
      status: "error",
      message: "PDF must be 10 MB or smaller.",
    });
  });
});
