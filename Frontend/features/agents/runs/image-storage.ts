import "server-only";

import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import sharp from "sharp";

import {
  agentImageThumbnailPath,
  agentVideoThumbnailPath,
} from "@/features/agents/runs/schema";
import { createAdminClient } from "@/lib/supabase/admin";

export const agentImagesBucket = "agent-images";
export const agentImageSignedUrlTtlSeconds = 60 * 30;
export const AGENT_IMAGE_THUMB_MAX_EDGE = 480;

export async function uploadAgentImagePng({
  storagePath,
  pngBytes,
}: {
  storagePath: string;
  pngBytes: Buffer;
}) {
  await uploadAgentBinary({
    storagePath,
    bytes: pngBytes,
    contentType: "image/png",
  });
  await uploadAgentImageThumbnail({ storagePath, imageBytes: pngBytes });
}

/** History files are opaque JPEG so a download cannot keep a transparent background. */
export async function opaqueHistoryJpeg(imageBytes: Buffer) {
  return sharp(imageBytes, {
    failOn: "none",
    limitInputPixels: 100_000_000,
  })
    .rotate()
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 92, mozjpeg: true, chromaSubsampling: "4:4:4" })
    .toBuffer();
}

export async function uploadAgentHistoryImage({
  storagePath,
  imageBytes,
}: {
  storagePath: string;
  imageBytes: Buffer;
}) {
  const jpegBytes = await opaqueHistoryJpeg(imageBytes);
  await uploadAgentBinary({
    storagePath,
    bytes: jpegBytes,
    contentType: "image/jpeg",
  });
  await uploadAgentImageThumbnail({ storagePath, imageBytes: jpegBytes });
  return jpegBytes;
}

export async function uploadAgentVideoMp4({
  storagePath,
  videoBytes,
}: {
  storagePath: string;
  videoBytes: Buffer;
}) {
  await uploadAgentBinary({
    storagePath,
    bytes: videoBytes,
    contentType: "video/mp4",
  });
  await uploadAgentVideoThumbnail({ storagePath, videoBytes });
}

export async function makeAgentImageThumbnail(imageBytes: Buffer) {
  return sharp(imageBytes, {
    failOn: "error",
    limitInputPixels: 100_000_000,
  })
    .rotate()
    .flatten({ background: "#ffffff" })
    .resize({
      width: AGENT_IMAGE_THUMB_MAX_EDGE,
      height: AGENT_IMAGE_THUMB_MAX_EDGE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: 72, mozjpeg: true })
    .toBuffer();
}

async function uploadAgentImageThumbnail({
  storagePath,
  imageBytes,
}: {
  storagePath: string;
  imageBytes: Buffer;
}) {
  const thumbPath = agentImageThumbnailPath(storagePath);
  if (!thumbPath) return;
  try {
    const bytes = await makeAgentImageThumbnail(imageBytes);
    await uploadAgentBinary({
      storagePath: thumbPath,
      bytes,
      contentType: "image/jpeg",
    });
  } catch {
    // Full image upload already succeeded; the list can fall back to it.
  }
}

/** Object key for a section document inside the MinIO-backed agent-images bucket. */
export function agentDocumentStoragePath(brandId: string, runId: string) {
  return `${brandId}/${runId}/document.html`;
}

export async function uploadAgentDocumentHtml({
  storagePath,
  html,
}: {
  storagePath: string;
  html: string;
}) {
  await uploadAgentBinary({
    storagePath,
    bytes: Buffer.from(html, "utf8"),
    contentType: "text/html; charset=utf-8",
  });
}

export async function uploadAgentBinary({
  storagePath,
  bytes,
  contentType,
}: {
  storagePath: string;
  bytes: Buffer;
  contentType: string;
}) {
  const admin = createAdminClient();
  const { error } = await admin.storage
    .from(agentImagesBucket)
    .upload(storagePath, bytes, {
      cacheControl: "3600",
      contentType,
      upsert: false,
    });
  if (error) throw error;
}

export async function downloadAgentImage(storagePath: string) {
  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from(agentImagesBucket)
    .download(storagePath);
  if (error || !data) throw error ?? new Error("Generated image is missing.");
  return Buffer.from(await data.arrayBuffer());
}

export async function createAgentImageSignedUrl(storagePath: string) {
  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from(agentImagesBucket)
    .createSignedUrl(storagePath, agentImageSignedUrlTtlSeconds);
  if (error) throw error;
  return data.signedUrl;
}

export async function createAgentImageSignedUrls(storagePaths: string[]) {
  return Promise.all(storagePaths.map(createAgentImageSignedUrl));
}

function storageParentAndName(storagePath: string) {
  const slash = storagePath.lastIndexOf("/");
  if (slash < 0) return { dir: "", name: storagePath };
  return { dir: storagePath.slice(0, slash), name: storagePath.slice(slash + 1) };
}

async function agentStorageObjectExists(storagePath: string) {
  const admin = createAdminClient();
  const { dir, name } = storageParentAndName(storagePath);
  const { data, error } = await admin.storage.from(agentImagesBucket).list(dir, {
    limit: 100,
    search: name,
  });
  if (error || !data) return false;
  return data.some((entry) => entry.name === name);
}

async function storeThumbnail(thumbPath: string, imageBytes: Buffer) {
  const bytes = await makeAgentImageThumbnail(imageBytes);
  try {
    await uploadAgentBinary({
      storagePath: thumbPath,
      bytes,
      contentType: "image/jpeg",
    });
  } catch {
    // A parallel history load may have stored the same thumbnail.
  }
}

async function extractVideoPoster(videoBytes: Buffer) {
  const dir = await mkdtemp(path.join(tmpdir(), "bex-poster-"));
  const input = path.join(dir, "clip.mp4");
  const output = path.join(dir, "poster.jpg");
  try {
    await writeFile(input, videoBytes);
    await new Promise<void>((resolve, reject) => {
      const child = spawn(
        "ffmpeg",
        ["-y", "-i", input, "-frames:v", "1", "-q:v", "8", output],
        { stdio: "ignore" },
      );
      child.on("error", reject);
      child.on("close", (code) => {
        if (code === 0) resolve();
        else reject(new Error(`ffmpeg exited ${code}`));
      });
    });
    return await readFile(output);
  } catch {
    return null;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function uploadAgentVideoThumbnail({
  storagePath,
  videoBytes,
}: {
  storagePath: string;
  videoBytes: Buffer;
}) {
  const thumbPath = agentVideoThumbnailPath(storagePath);
  if (!thumbPath) return;
  try {
    const poster = await extractVideoPoster(videoBytes);
    if (!poster) return;
    await storeThumbnail(thumbPath, poster);
  } catch {
    // The video upload already succeeded; the list can show a light placeholder.
  }
}

/** Create a list thumbnail the first time history asks for an older image or video. */
export async function ensureAgentImageThumbnail(thumbPath: string) {
  if (!/\.(?:video\.)?thumb\.jpe?g$/i.test(thumbPath)) return;
  if (await agentStorageObjectExists(thumbPath)) return;
  if (/\.video\.thumb\.jpe?g$/i.test(thumbPath)) {
    const videoPath = thumbPath.replace(/\.video\.thumb\.jpe?g$/i, ".mp4");
    let videoBytes: Buffer;
    try {
      videoBytes = await downloadAgentImage(videoPath);
    } catch {
      return;
    }
    const poster = await extractVideoPoster(videoBytes);
    if (!poster) return;
    await storeThumbnail(thumbPath, poster);
    return;
  }
  const stem = thumbPath.replace(/\.thumb\.jpe?g$/i, "");
  let imageBytes: Buffer | null = null;
  for (const extension of [".jpg", ".jpeg", ".png", ".webp"]) {
    const fullPath = `${stem}${extension}`;
    if (!(await agentStorageObjectExists(fullPath))) continue;
    try {
      imageBytes = await downloadAgentImage(fullPath);
      break;
    } catch {
      imageBytes = null;
    }
  }
  if (!imageBytes) return;
  await storeThumbnail(thumbPath, imageBytes);
}

/** Sign each path independently so a missing thumbnail does not fail the batch. */
export async function createAgentImageSignedUrlsLoose(storagePaths: string[]) {
  return Promise.all(
    storagePaths.map(async (storagePath) => {
      try {
        if (/\.thumb\.jpe?g$/i.test(storagePath)) {
          await ensureAgentImageThumbnail(storagePath);
          if (!(await agentStorageObjectExists(storagePath))) return null;
        }
        return await createAgentImageSignedUrl(storagePath);
      } catch {
        return null;
      }
    }),
  );
}

export async function deleteAgentMedia(storagePath: string) {
  const admin = createAdminClient();
  const paths = [storagePath];
  const thumbPath =
    agentImageThumbnailPath(storagePath) ?? agentVideoThumbnailPath(storagePath);
  if (thumbPath) paths.push(thumbPath);
  const { error } = await admin.storage.from(agentImagesBucket).remove(paths);
  if (error) throw error;
}
