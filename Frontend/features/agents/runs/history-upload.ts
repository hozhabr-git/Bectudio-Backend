export const HISTORY_UPLOAD_MAX_BYTES = 12 * 1024 * 1024;

const HISTORY_UPLOAD_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export function readHistoryUpload(input: {
  mediaType?: string;
  base64?: string;
}) {
  const mediaType = input.mediaType?.trim() ?? "";
  if (!HISTORY_UPLOAD_TYPES.has(mediaType)) {
    return {
      ok: false as const,
      message: "Upload a PNG, JPEG, or WebP image.",
    };
  }
  const base64 = (input.base64 ?? "").replace(/\s/g, "");
  if (!base64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    return { ok: false as const, message: "This image could not be read." };
  }
  const bytes = Buffer.from(base64, "base64");
  if (bytes.length === 0 || bytes.length > HISTORY_UPLOAD_MAX_BYTES) {
    return { ok: false as const, message: "Use an image under 12 MB." };
  }
  return {
    ok: true as const,
    mediaType: mediaType as "image/png" | "image/jpeg" | "image/webp",
    bytes,
  };
}
