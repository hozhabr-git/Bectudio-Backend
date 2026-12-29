import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "token" }) }),
}));
vi.mock("@/lib/backend/api", () => ({
  ACCESS_COOKIE: "access",
  backendFetch: vi.fn(),
}));
vi.mock("@/features/brand-owner-note/attachments", () => ({
  readAttachment: vi.fn(async () => Buffer.from("image")),
}));
import { backendFetch } from "@/lib/backend/api";
import { readAttachment } from "@/features/brand-owner-note/attachments";
import { getBrainImageReferences } from "@/features/brain-attachments/queries";
import type { BrainAttachment } from "@/features/brain-attachments/types";
const asset = (
  id: string,
  title: string,
  kind: BrainAttachment["kind"],
): BrainAttachment => ({
  id,
  title,
  kind,
  brandId: "brand",
  questionId: null,
  description: "Owner constraint",
  extractedText: "Observations",
  file: { id, name: "image.png", mimeType: "image/png", size: 5 },
  revision: 1,
  createdAt: "",
  updatedAt: "",
});
beforeEach(() => vi.clearAllMocks());
describe("Brain visual references", () => {
  it("selects named Persian references before default identity assets and excludes unrequested products", async () => {
    vi.mocked(backendFetch).mockResolvedValue({
      ok: true,
      status: 200,
      message: "",
      data: [
        asset("logo", "لوگوی اصلی", "logo"),
        asset("old-logo", "لوگوی قدیم", "logo"),
        asset("product", "محصول جدید", "product"),
        asset("character", "کاراکتر نظری", "character"),
      ],
    });
    const result = await getBrainImageReferences(
      "brand",
      "از کاراکتر نظری استفاده کن",
    );
    expect(result.map((item) => item.name)).toEqual([
      "کاراکتر نظری",
      "لوگوی اصلی",
    ]);
    expect(result[0]).toMatchObject({
      role: "character",
      base64: Buffer.from("image").toString("base64"),
      promptHint: "Owner constraint",
    });
    expect(readAttachment).toHaveBeenCalledTimes(2);
  });
  it("does not read private files after denied or mismatched brand access", async () => {
    vi.mocked(backendFetch).mockResolvedValue({
      ok: false,
      status: 403,
      message: "Forbidden",
      data: null,
    });
    await expect(getBrainImageReferences("brand", "logo")).rejects.toThrow();
    vi.mocked(backendFetch).mockResolvedValue({
      ok: true,
      status: 200,
      message: "",
      data: [asset("logo", "Logo", "logo")],
    });
    await expect(
      getBrainImageReferences("another-brand", "Logo"),
    ).rejects.toThrow("brand mismatch");
    expect(readAttachment).not.toHaveBeenCalled();
  });
});
