import { backendProviderFetch } from "@/lib/backend/provider-fetch";
import "server-only";

import sharp from "sharp";

import { DomainError } from "@/lib/errors";
import { logServerInfo } from "@/lib/logging/server";
import {
  getHiggsfieldAuthHeaders,
  HIGGSFIELD_API_BASE_URL,
  higgsfieldErrorMessage,
  parseHiggsfieldRequest,
} from "@/lib/video/higgsfield";
import { parseHiggsfieldDataUrl } from "@/lib/video/prompt-tags";

const HIGGSFIELD_STILL_MAX_EDGE = 2048;
const HIGGSFIELD_STILL_MAX_PIXELS = 100_000_000;

type HiggsfieldUploadSlot = {
  public_url?: string;
  upload_url?: string;
  upload_method?: string;
  upload_headers?: Record<string, string>;
};

export async function fitHiggsfieldStillBytes({
  bytes,
  contentType,
}: {
  bytes: Buffer;
  contentType: string;
}): Promise<{ bytes: Buffer; contentType: string }> {
  try {
    const image = sharp(bytes, {
      failOn: "error",
      limitInputPixels: HIGGSFIELD_STILL_MAX_PIXELS,
    }).rotate();
    const metadata = await image.metadata();
    const width = metadata.width ?? 0;
    const height = metadata.height ?? 0;
    if (
      width <= 0 ||
      height <= 0 ||
      (width <= HIGGSFIELD_STILL_MAX_EDGE && height <= HIGGSFIELD_STILL_MAX_EDGE)
    ) {
      return { bytes, contentType };
    }
    const fitted = await image
      .resize({
        width: HIGGSFIELD_STILL_MAX_EDGE,
        height: HIGGSFIELD_STILL_MAX_EDGE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 90, mozjpeg: true })
      .toBuffer();
    return { bytes: fitted, contentType: "image/jpeg" };
  } catch {
    return { bytes, contentType };
  }
}

function readHttpsUrl(value: unknown) {
  return typeof value === "string" && /^https?:\/\//i.test(value.trim())
    ? value.trim()
    : "";
}

function s3UploadHeaders(
  uploadHeaders: Record<string, string> | undefined,
  contentType: string,
) {
  const headers: Record<string, string> = { ...(uploadHeaders ?? {}) };
  delete headers.Authorization;
  delete headers.authorization;
  if (!headers["Content-Type"] && !headers["content-type"]) {
    headers["Content-Type"] = contentType;
  }
  return headers;
}

export async function uploadHiggsfieldFile({
  bytes,
  contentType,
  fetchImpl = backendProviderFetch,
}: {
  bytes: Buffer;
  contentType: string;
  fetchImpl?: typeof fetch;
}): Promise<string> {
  const slotResponse = await fetchImpl(
    `${HIGGSFIELD_API_BASE_URL}/files/generate-upload-url`,
    {
      method: "POST",
      headers: {
        ...(await getHiggsfieldAuthHeaders()),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ content_type: contentType }),
    },
  );
  const slotRaw = await slotResponse.text();
  if (!slotResponse.ok) {
    const detail = higgsfieldErrorMessage(
      parseHiggsfieldRequest(slotRaw),
      slotRaw,
      slotResponse.status,
    );
    throw new DomainError(
      "higgsfield_request",
      `Higgsfield image reference upload failed: ${detail}`,
    );
  }

  let slot: HiggsfieldUploadSlot = {};
  try {
    slot = JSON.parse(slotRaw) as HiggsfieldUploadSlot;
  } catch {
    slot = {};
  }
  const publicUrl = readHttpsUrl(slot.public_url);
  const uploadUrl = readHttpsUrl(slot.upload_url);
  if (!publicUrl || !uploadUrl) {
    throw new DomainError(
      "higgsfield_request",
      "Higgsfield did not return a file upload URL.",
    );
  }

  const headers = s3UploadHeaders(slot.upload_headers, contentType);
  const putResponse = await fetchImpl(uploadUrl, {
    method: (slot.upload_method ?? "PUT").toUpperCase(),
    headers,
    body: new Uint8Array(bytes),
  });
  if (!putResponse.ok) {
    throw new DomainError(
      "higgsfield_request",
      "Could not upload the still to Higgsfield storage.",
    );
  }

  logServerInfo({
    label: "[media] higgsfield file upload",
    metadata: { publicUrl, contentType },
  });
  return publicUrl;
}

export async function resolveHiggsfieldMediaUrls(
  stills: Array<{ id: string; source: string }>,
  fetchImpl: typeof fetch = backendProviderFetch,
): Promise<Array<{ id: string; url: string }>> {
  const resolved: Array<{ id: string; url: string }> = [];
  for (const still of stills) {
    const data = parseHiggsfieldDataUrl(still.source);
    if (data) {
      const fitted = await fitHiggsfieldStillBytes({
        bytes: data.bytes,
        contentType: data.contentType,
      });
      resolved.push({
        id: still.id,
        url: await uploadHiggsfieldFile({
          bytes: fitted.bytes,
          contentType: fitted.contentType,
          fetchImpl,
        }),
      });
      continue;
    }
    const httpsUrl = still.source.trim();
    if (/^https?:\/\//i.test(httpsUrl)) {
      resolved.push({ id: still.id, url: httpsUrl });
    }
  }
  return resolved;
}
