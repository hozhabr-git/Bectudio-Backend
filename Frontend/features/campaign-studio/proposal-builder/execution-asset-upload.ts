import "server-only";

import { createHash } from "node:crypto";
import { extname } from "node:path";

import sharp, { type Metadata } from "sharp";

import { DomainError } from "@/lib/errors";

export const maxExecutionAssetBytes = 20 * 1024 * 1024;
export const executionAssetDimensionLimit = 8192;
export const executionAssetPixelLimit = 40_000_000;

const formats = {
  ".png": { mimeType: "image/png", sharpFormat: "png" },
  ".jpg": { mimeType: "image/jpeg", sharpFormat: "jpeg" },
  ".jpeg": { mimeType: "image/jpeg", sharpFormat: "jpeg" },
  ".webp": { mimeType: "image/webp", sharpFormat: "webp" },
} as const;

function sha256(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}

function hasSignature(bytes: Buffer, extension: keyof typeof formats) {
  if (extension === ".png") {
    return (
      bytes.length >= 8 &&
      bytes.subarray(0, 8).equals(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      )
    );
  }
  if (extension === ".jpg" || extension === ".jpeg") {
    return (
      bytes.length >= 4 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff
    );
  }
  return (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP"
  );
}

function reject(message: string): never {
  throw new DomainError("EXECUTION_ASSET_INVALID_FILE", message);
}

export async function validateAndCanonicalizeExecutionAssetUpload(file: File) {
  if (!(file instanceof File) || file.size <= 0) {
    reject("Choose a PNG, JPEG or WebP execution Asset.");
  }
  if (file.size > maxExecutionAssetBytes) {
    reject("Execution Assets must be 20 MB or smaller.");
  }

  const extension = extname(file.name).toLowerCase() as keyof typeof formats;
  const expected = formats[extension];
  if (!expected || file.type.toLowerCase() !== expected.mimeType) {
    reject("Execution Asset extension and MIME type do not match.");
  }

  const originalBytes = Buffer.from(await file.arrayBuffer());
  if (originalBytes.byteLength !== file.size || !hasSignature(originalBytes, extension)) {
    reject("Execution Asset binary signature is invalid.");
  }

  let metadata: Metadata;
  try {
    metadata = await sharp(originalBytes, {
      failOn: "error",
      limitInputPixels: executionAssetPixelLimit,
    }).metadata();
  } catch {
    reject("Execution Asset image content could not be verified.");
  }
  if (
    metadata.format !== expected.sharpFormat ||
    !metadata.width ||
    !metadata.height ||
    metadata.width > executionAssetDimensionLimit ||
    metadata.height > executionAssetDimensionLimit ||
    metadata.width * metadata.height > executionAssetPixelLimit ||
    (metadata.pages ?? 1) !== 1
  ) {
    reject("Execution Asset dimensions or image format are invalid.");
  }

  let canonicalPng: Buffer;
  try {
    canonicalPng = await sharp(originalBytes, {
      failOn: "error",
      limitInputPixels: executionAssetPixelLimit,
    })
      .rotate()
      .png({ compressionLevel: 9, progressive: false })
      .toBuffer();
  } catch {
    reject("Execution Asset could not be normalized safely.");
  }
  if (canonicalPng.byteLength > maxExecutionAssetBytes) {
    reject("The normalized execution Asset exceeds the 20 MB limit.");
  }

  const canonicalMetadata = await sharp(canonicalPng, {
    failOn: "error",
    limitInputPixels: executionAssetPixelLimit,
  }).metadata();
  if (!canonicalMetadata.width || !canonicalMetadata.height) {
    reject("Execution Asset dimensions could not be verified.");
  }

  return {
    pngBytes: canonicalPng,
    contentHash: sha256(canonicalPng),
    byteSize: canonicalPng.byteLength,
    width: canonicalMetadata.width,
    height: canonicalMetadata.height,
    original: {
      name: file.name.slice(0, 255),
      mimeType: expected.mimeType,
      byteSize: originalBytes.byteLength,
      contentHash: sha256(originalBytes),
    },
  };
}
