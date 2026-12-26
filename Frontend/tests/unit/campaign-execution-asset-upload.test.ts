import sharp from "sharp";
import { describe, expect, it } from "vitest";

import {
  maxExecutionAssetBytes,
  validateAndCanonicalizeExecutionAssetUpload,
} from "@/features/campaign-studio/proposal-builder/execution-asset-upload";

async function imageFile(
  format: "png" | "jpeg" | "webp",
  name: string,
  mimeType: string,
) {
  const bytes = await sharp({
    create: {
      width: 32,
      height: 18,
      channels: 3,
      background: { r: 18, g: 132, b: 160 },
    },
  })
    .toFormat(format)
    .toBuffer();
  return new File([Uint8Array.from(bytes)], name, { type: mimeType });
}

describe("Campaign execution Asset upload security", () => {
  it.each([
    ["png", "asset.png", "image/png"],
    ["jpeg", "asset.jpg", "image/jpeg"],
    ["webp", "asset.webp", "image/webp"],
  ] as const)("accepts verified %s and emits a canonical private PNG", async (format, name, mimeType) => {
    const result = await validateAndCanonicalizeExecutionAssetUpload(
      await imageFile(format, name, mimeType),
    );

    expect(result.pngBytes.subarray(0, 8)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    );
    expect(result.width).toBe(32);
    expect(result.height).toBe(18);
    expect(result.contentHash).toMatch(/^[a-f0-9]{64}$/);
    expect(result.original.contentHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("rejects mismatched extension, MIME, signature, and excessive size", async () => {
    const png = await imageFile("png", "asset.png", "image/png");
    const pngBytes = await png.arrayBuffer();

    await expect(
      validateAndCanonicalizeExecutionAssetUpload(
        new File([pngBytes], "asset.jpg", { type: "image/png" }),
      ),
    ).rejects.toMatchObject({ code: "EXECUTION_ASSET_INVALID_FILE" });
    await expect(
      validateAndCanonicalizeExecutionAssetUpload(
        new File([pngBytes], "asset.png", { type: "image/jpeg" }),
      ),
    ).rejects.toMatchObject({ code: "EXECUTION_ASSET_INVALID_FILE" });
    await expect(
      validateAndCanonicalizeExecutionAssetUpload(
        new File(["not an image"], "asset.png", { type: "image/png" }),
      ),
    ).rejects.toMatchObject({ code: "EXECUTION_ASSET_INVALID_FILE" });
    await expect(
      validateAndCanonicalizeExecutionAssetUpload(
        new File([new Uint8Array(maxExecutionAssetBytes + 1)], "asset.png", {
          type: "image/png",
        }),
      ),
    ).rejects.toMatchObject({ code: "EXECUTION_ASSET_INVALID_FILE" });
  });
});
