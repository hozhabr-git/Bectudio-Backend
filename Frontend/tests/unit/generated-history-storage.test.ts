import { readFileSync } from "node:fs";
import path from "node:path";

import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

const upload = vi.fn(async (_path: string, _bytes: Buffer, _options: unknown) => ({ error: null }));
const from = vi.fn(() => ({ upload }));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    storage: { from },
  }),
}));

import {
  agentDocumentStoragePath,
  agentImagesBucket,
  opaqueHistoryJpeg,
  uploadAgentDocumentHtml,
  uploadAgentHistoryImage,
} from "@/features/agents/runs/image-storage";

describe("generated history storage", () => {
  beforeEach(() => {
    upload.mockClear();
    from.mockClear();
  });

  it("writes section documents into the MinIO-backed agent-images bucket", async () => {
    const storagePath = agentDocumentStoragePath("brand-1", "run-1");

    await uploadAgentDocumentHtml({
      storagePath,
      html: "<h1>Social</h1>",
    });

    expect(storagePath).toBe("brand-1/run-1/document.html");
    expect(from).toHaveBeenCalledWith(agentImagesBucket);
    expect(upload).toHaveBeenCalledWith(
      storagePath,
      expect.any(Buffer),
      expect.objectContaining({ contentType: "text/html; charset=utf-8" }),
    );

    const compose = readFileSync(
      path.join(process.cwd(), "docker-compose.yml"),
      "utf8",
    );
    const minioCompose = readFileSync(
      path.join(process.cwd(), "docker/supabase/docker-compose.s3.yml"),
      "utf8",
    );
    expect(compose).toContain("docker/supabase/docker-compose.s3.yml");
    expect(compose).toContain("STORAGE_BACKEND: s3");
    expect(compose).toContain("GLOBAL_S3_ENDPOINT: http://minio:9000");
    expect(compose).toContain("GLOBAL_S3_BUCKET: ${GLOBAL_S3_BUCKET}");
    expect(compose).toContain("AWS_ACCESS_KEY_ID: ${MINIO_ROOT_USER}");
    expect(compose).toContain("AWS_SECRET_ACCESS_KEY: ${MINIO_ROOT_PASSWORD}");
    expect(compose).toMatch(
      /minio:\n {4}restart: unless-stopped\n {4}ports: !override/,
    );
    expect(compose).toMatch(/minio-createbucket:\n {4}restart: on-failure/);
    expect(minioCompose).toContain(
      "mc mb --ignore-existing supa-minio/${GLOBAL_S3_BUCKET}",
    );
  });

  it("saves a generated image as an opaque JPEG", async () => {
    const transparent = await sharp({
      create: {
        width: 8,
        height: 8,
        channels: 4,
        background: { r: 12, g: 40, b: 90, alpha: 0 },
      },
    })
      .png()
      .toBuffer();

    const jpeg = await opaqueHistoryJpeg(transparent);
    const meta = await sharp(jpeg).metadata();
    expect(jpeg.subarray(0, 2).toString("hex")).toBe("ffd8");
    expect(meta.format).toBe("jpeg");
    expect(meta.hasAlpha).toBeFalsy();

    await uploadAgentHistoryImage({
      storagePath: "brand-1/run-1/0.jpg",
      imageBytes: transparent,
    });
    expect(upload).toHaveBeenCalledWith(
      "brand-1/run-1/0.jpg",
      expect.any(Buffer),
      expect.objectContaining({ contentType: "image/jpeg" }),
    );
    const saved = upload.mock.calls.find(
      (call) => call[0] === "brand-1/run-1/0.jpg",
    )?.[1];
    expect(saved?.subarray(0, 2).toString("hex")).toBe("ffd8");
  });
});
