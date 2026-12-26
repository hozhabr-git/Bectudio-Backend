import sharp from "sharp";

/** Seedream rejects a reference whose decoded size is above this. */
export const SEEDREAM_REFERENCE_MAX_PIXELS = 36_000_000;

export function seedreamReferenceSize(
  width: number,
  height: number,
  maxPixels = SEEDREAM_REFERENCE_MAX_PIXELS,
): { width: number; height: number } | null {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 1 ||
    height < 1 ||
    maxPixels < 1
  ) {
    return null;
  }
  const roundedWidth = Math.round(width);
  const roundedHeight = Math.round(height);
  if (roundedWidth * roundedHeight <= maxPixels) {
    return { width: roundedWidth, height: roundedHeight };
  }
  const scale = Math.sqrt(maxPixels / (roundedWidth * roundedHeight));
  let nextWidth = Math.max(1, Math.floor(roundedWidth * scale));
  let nextHeight = Math.max(1, Math.floor(roundedHeight * scale));
  while (nextWidth * nextHeight > maxPixels) {
    if (nextWidth >= nextHeight && nextWidth > 1) nextWidth -= 1;
    else if (nextHeight > 1) nextHeight -= 1;
    else break;
  }
  return { width: nextWidth, height: nextHeight };
}

export async function fitSeedreamReferenceBytes(
  bytes: Buffer,
  maxPixels = SEEDREAM_REFERENCE_MAX_PIXELS,
): Promise<{
  bytes: Buffer;
  contentType: "image/png" | "image/jpeg" | "image/webp";
  resized: boolean;
  width: number;
  height: number;
}> {
  const image = sharp(bytes, { failOn: "none" }).rotate();
  const metadata = await image.metadata();
  const fitted = seedreamReferenceSize(
    metadata.width ?? 0,
    metadata.height ?? 0,
    maxPixels,
  );
  if (!fitted) {
    throw new Error("A reference image could not be read for Seedream.");
  }
  if (
    fitted.width === metadata.width &&
    fitted.height === metadata.height
  ) {
    return {
      bytes,
      contentType: contentTypeForFormat(metadata.format),
      resized: false,
      width: fitted.width,
      height: fitted.height,
    };
  }
  const output = await image
    .resize({
      width: fitted.width,
      height: fitted.height,
      fit: "fill",
      withoutEnlargement: true,
    })
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer();
  return {
    bytes: output,
    contentType: "image/jpeg",
    resized: true,
    width: fitted.width,
    height: fitted.height,
  };
}

function contentTypeForFormat(
  format: string | undefined,
): "image/png" | "image/jpeg" | "image/webp" {
  if (format === "jpeg" || format === "jpg") return "image/jpeg";
  if (format === "webp") return "image/webp";
  return "image/png";
}
