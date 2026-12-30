import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// These transport tests run as an explicitly permitted guest brand.
vi.mock("@/features/provider-settings/store", () => ({ getBrandGuestSetting: vi.fn(async () => true) }));
vi.mock("@/features/brands/api-keys", () => ({ getGlobalProviderApiKey: vi.fn(async () => null) }));
vi.mock("@/lib/backend/api", () => ({ readBackendUser: vi.fn(async () => ({ id: "owner" })) }));
vi.mock("@/features/access/queries", () => ({ getBrandAccessSummaryForProfile: vi.fn(async () => ({ status: "ACTIVE_ACCESS", brandId: "guest" })) }));

import { DomainError } from "@/lib/errors";
import {
  coerceVideoGeneratorProvider,
  coerceVideoGeneratorType,
  DEFAULT_HIGGSFIELD_MODEL,
  readDefaultVideoQuality,
  readHiggsfieldCatalog,
  readHiggsfieldModel,
  readHiggsfieldTransport,
  readVideoGeneratorConfig,
} from "@/lib/video/config";
import { createVideoGeneratorStrategy } from "@/lib/video/factory";
import { generateVideo } from "@/lib/video";
import { HiggsfieldApiVideoStrategy } from "@/lib/video/higgsfield-api-strategy";
import {
  getHiggsfieldAuthHeaders,
  getHiggsfieldCredentials,
  higgsfieldEndpointId,
  higgsfieldStatusUrl,
  parseHiggsfieldRequest,
} from "@/lib/video/higgsfield";
import { resolveHiggsfieldMcpAccessToken, higgsfieldMcpCredentialCandidates } from "@/lib/video/higgsfield-mcp-auth";
import { isHiggsfieldConnectionError } from "@/lib/video/higgsfield-sdk";
import {
  HiggsfieldMcpVideoStrategy,
  isHiggsfieldMcpHandshakeError,
  pickImageTool,
  pickVideoTool,
} from "@/lib/video/higgsfield-mcp-strategy";
import {
  fitHiggsfieldStillBytes,
  uploadHiggsfieldFile,
} from "@/lib/video/higgsfield-upload";
import sharp from "sharp";
import { OpenRouterVideoStrategy } from "@/lib/video/openrouter-strategy";
import {
  bindHiggsfieldVideoPrompt,
  bindSeedanceReferencePrompt,
  ensurePromptMentions,
  extractHiggsfieldMentions,
  rewriteCloudHiggsfieldPrompt,
  rewriteMcpHiggsfieldPrompt,
} from "@/lib/video/prompt-tags";

vi.mock("@/lib/openrouter/client", () => ({
  getOpenRouterApiKeyForBrand: vi.fn(async () => "or-test-key"),
  getOpenRouterRequestHeaders: () => ({
    "HTTP-Referer": "http://localhost:3000",
  }),
}));

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.mocked(console.info).mockRestore();
  vi.mocked(console.error).mockRestore();
});

const ENV_KEYS = [
  "VIDEO_PROVIDER",
  "HIGGSFIELD_TRANSPORT",
  "HIGGSFIELD_MODEL",
  "AI_MODEL_VIDEO",
  "VIDEO_QUALITY",
  "HIGGSFIELD_WORKSPACE_ID",
  "HF_WORKSPACE_ID",
  "VIDEO_GENERATOR_PROVIDER",
  "VIDEO_GENERATOR_TYPE",
  "HF_CREDENTIALS",
  "HF_KEY",
  "HF_API_KEY_ID",
  "HF_API_KEY_SECRET",
  "HIGGSFIELD_SECRET_KEY",
  "HF_MCP_URL",
  "HF_MCP_ACCESS_TOKEN",
] as const;

const videoInput = {
  brandId: "brand-1",
  model: "bytedance/seedance-2.5" as const,
  prompt: "A cinematic scene at sunset",
  quality: "480p" as const,
  durationSeconds: 5,
  aspectRatio: "16:9" as const,
};

function jsonResponse(body: unknown, init?: ResponseInit) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json", ...init?.headers },
    ...init,
  });
}

describe("video generator config", () => {
  const snapshot: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const key of ENV_KEYS) {
      snapshot[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (snapshot[key] === undefined) delete process.env[key];
      else process.env[key] = snapshot[key];
    }
  });

  it("reads Higgsfield and Seedance from env", () => {
    expect(() => readVideoGeneratorConfig()).toThrow(/VIDEO_PROVIDER|AI_MODEL_VIDEO|HIGGSFIELD_TRANSPORT/);

    process.env.VIDEO_PROVIDER = "higgsfield";
    process.env.HIGGSFIELD_TRANSPORT = "api";
    process.env.AI_MODEL_VIDEO = "seedance_2_5";
    expect(readVideoGeneratorConfig()).toEqual({
      provider: "higgsfield",
      type: "api",
      model: DEFAULT_HIGGSFIELD_MODEL,
    });
    expect(() => coerceVideoGeneratorProvider("openrouter")).toThrow(/VIDEO_PROVIDER/);
    expect(coerceVideoGeneratorType("API")).toBe("api");
    expect(() => coerceVideoGeneratorType("mcp")).toThrow(/HIGGSFIELD_TRANSPORT/);
    expect(readHiggsfieldCatalog()).toBe("seedance_2_5");
    expect(readHiggsfieldModel()).toBe(DEFAULT_HIGGSFIELD_MODEL);
    expect(readDefaultVideoQuality()).toBe("480p");

    process.env.AI_MODEL_VIDEO = "seedance_2_mini";
    expect(readVideoGeneratorConfig()).toEqual({
      provider: "higgsfield",
      type: "api",
      model: "bytedance/seedance-2.0/text-to-video",
    });
    process.env.HIGGSFIELD_TRANSPORT = "mcp";
    expect(() => readHiggsfieldTransport()).toThrow(/HIGGSFIELD_TRANSPORT/);
    process.env.HIGGSFIELD_TRANSPORT = "api";
    process.env.VIDEO_QUALITY = "1080p";
    expect(readDefaultVideoQuality()).toBe("1080p");
    process.env.VIDEO_QUALITY = "4k";
    expect(readDefaultVideoQuality()).toBe("480p");
  });

  it("reads the shared image transport without requiring video model config", () => {
    process.env.HIGGSFIELD_TRANSPORT = "api";
    expect(readHiggsfieldTransport()).toBe("api");
    expect(() => readHiggsfieldModel()).toThrow(/AI_MODEL_VIDEO/);
  });

  it("builds guest Higgsfield credentials from the configured platform keys", async () => {
    await expect(getHiggsfieldCredentials()).rejects.toThrow(DomainError);

    process.env.HF_API_KEY_ID = "key-id";
    process.env.HF_API_KEY_SECRET = "key-secret";
    expect(await getHiggsfieldCredentials()).toBe("key-id:key-secret");
    expect(await getHiggsfieldAuthHeaders()).toEqual({
      Authorization: "Key key-id:key-secret",
    });

    process.env.HF_CREDENTIALS = "cred-id:cred-secret";
    process.env.HIGGSFIELD_SECRET_KEY = "ignored-secret";
    process.env.HIGGSFIELD_WORKSPACE_ID = "workspace-1";
    expect(await getHiggsfieldCredentials()).toBe("cred-id:cred-secret");
    expect(await getHiggsfieldAuthHeaders()).toEqual({
      Authorization: "Key cred-id:cred-secret",
      "HF-Workspace-Id": "workspace-1",
    });
  });
});

describe("Higgsfield prompt tags", () => {
  it("promotes named characters in chat into @tags", () => {
    expect(ensurePromptMentions("sofia and leo in a cafe", ["Sofia", "Leo"])).toBe(
      "@Sofia and @Leo in a cafe",
    );
  });

  it("detects @tags without treating emails as mentions", () => {
    expect(
      extractHiggsfieldMentions(
        "Film @BrandHero in @style light. Email art@brand.com.",
      ),
    ).toEqual({
      tags: ["BrandHero", "style"],
      elements: ["BrandHero"],
    });
  });

  it("binds matching @tags to [ImageN] by still order", () => {
    expect(
      bindSeedanceReferencePrompt("@mascot walks with @style light", [
        "logo",
        "pattern",
        "product",
        "mascot",
      ]),
    ).toBe("[Image4] walks with @style light");
  });

  it("rewrites Cloud prompts to [ImageN] and strips unknown @tags", () => {
    const rewritten = rewriteCloudHiggsfieldPrompt(
      "@hero walks with @style light https://cdn.example.com/hero.jpeg",
      ["https://cdn.example.com/hero.jpeg"],
    );
    expect(rewritten).toContain("[Image1] walks with @style light");
    expect(rewritten).not.toContain("[Image1]=hero");
    expect(rewritten).not.toContain("@hero");
    expect(rewritten).toContain("@style");
  });

  it("rewrites MCP prompts to completed element UUIDs", () => {
    expect(
      rewriteMcpHiggsfieldPrompt("@Hero walks with @style light", [
        {
          id: "11111111-1111-1111-1111-111111111111",
          name: "Hero",
          status: "completed",
          category: "character",
        },
      ]),
    ).toBe("<<<11111111-1111-1111-1111-111111111111>>> walks with @style light");
  });

  it("keeps unmatched MCP @tags so workspace elements stay in the prompt", () => {
    expect(
      rewriteMcpHiggsfieldPrompt("@Hero walks with @BrandPattern", [
        {
          id: "11111111-1111-1111-1111-111111111111",
          name: "Hero",
          status: "completed",
        },
      ]),
    ).toBe(
      "<<<11111111-1111-1111-1111-111111111111>>> walks with @BrandPattern",
    );
  });

  it("binds REST video stills to [ImageN] and MCP leftover tags to @name", () => {
    expect(
      bindHiggsfieldVideoPrompt({
        prompt: ensurePromptMentions("sofia and leo in a cafe", [
          "Sofia",
          "Leo",
        ]),
        stillNames: ["Sofia", "Leo"],
        binding: "api",
      }),
    ).toBe("[Image1] and [Image2] in a cafe");
    expect(
      bindHiggsfieldVideoPrompt({
        prompt: "@mascot walks with @BrandHero and @style light",
        stillNames: ["mascot"],
        binding: "mcp",
      }),
    ).toBe("[Image1] walks with @BrandHero and @style light");
  });

  it("treats nested Higgsfield job results as a completed video", () => {
    const parsed = parseHiggsfieldRequest(
      JSON.stringify({
        request_id: "req-nested",
        jobs: [
          {
            status: "in_progress",
            results: { raw: { url: "https://cdn.example.com/nested.mp4" } },
          },
        ],
      }),
    );
    expect(parsed.status).toBe("completed");
    expect(parsed.video?.url).toBe("https://cdn.example.com/nested.mp4");
  });

  it("polls api.higgsfield.ai even when Higgsfield returns a platform status_url", () => {
    expect(
      higgsfieldStatusUrl(
        "63f1f6ac-7962-48b3-81be-8a85ffe64af9",
        "https://platform.higgsfield.ai/requests/63f1f6ac-7962-48b3-81be-8a85ffe64af9/status",
      ),
    ).toBe(
      "https://api.higgsfield.ai/requests/63f1f6ac-7962-48b3-81be-8a85ffe64af9/status",
    );
  });
});

describe("video generator factory", () => {
  it("selects the Higgsfield API strategy", () => {
    expect(
      createVideoGeneratorStrategy({
        provider: "higgsfield",
        type: "api",
        model: DEFAULT_HIGGSFIELD_MODEL,
      }),
    ).toBeInstanceOf(HiggsfieldApiVideoStrategy);
  });

  it("maps Seedance models onto T2V or R2V from media", () => {
    expect(higgsfieldEndpointId("bytedance/seedance-2.5")).toBe(
      "bytedance/seedance-2.5/text-to-video",
    );
    expect(
      higgsfieldEndpointId("bytedance/seedance-2.5", "reference-to-video"),
    ).toBe("bytedance/seedance-2.5/reference-to-video");
    expect(higgsfieldEndpointId("bytedance/seedance-2.0")).toBe(
      "bytedance/seedance-2.0/text-to-video",
    );
  });
});

describe("Higgsfield connection errors", () => {
  it("detects refused Higgsfield sockets", () => {
    expect(
      isHiggsfieldConnectionError(
        new Error("connect ECONNREFUSED 50.7.85.38:443"),
      ),
    ).toBe(true);
  });
});

describe("Higgsfield API video strategy", () => {
  const snapshot: Record<string, string | undefined> = {};

  beforeEach(() => {
    snapshot.HF_CREDENTIALS = process.env.HF_CREDENTIALS;
    process.env.HF_CREDENTIALS = "hf-id:hf-secret";
  });

  afterEach(() => {
    if (snapshot.HF_CREDENTIALS === undefined) delete process.env.HF_CREDENTIALS;
    else process.env.HF_CREDENTIALS = snapshot.HF_CREDENTIALS;
  });

  it("subscribes to Seedance 2.5 text-to-video without extra fields", async () => {
    const subscribe = vi.fn(async (endpoint: string, options: { input: Record<string, unknown> }) => {
      expect(endpoint).toBe("bytedance/seedance-2.5/text-to-video");
      expect(options.input).toMatchObject({
        prompt: videoInput.prompt,
        duration: 5,
        resolution: "480p",
        aspect_ratio: "16:9",
        output_format: "mp4",
        generate_audio: true,
      });
      expect(options.input).not.toHaveProperty("tags");
      expect(options.input).not.toHaveProperty("elements");
      expect(options.input).not.toHaveProperty("image_urls");
      expect(options.input).not.toHaveProperty("audio_urls");
      return {
        status: "completed",
        request_id: "req-1",
        video: { url: "https://cdn.example.com/out.mp4" },
      };
    });
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "https://cdn.example.com/out.mp4") {
        return new Response(Buffer.from("mp4-bytes"), { status: 200 });
      }
      throw new Error(`unexpected fetch ${url}`);
    });

    const strategy = new HiggsfieldApiVideoStrategy({
      fetch: fetchImpl as typeof fetch,
      subscribe,
    });
    const result = await strategy.generate(videoInput);

    expect(result.jobId).toBe("req-1");
    expect(result.mimeType).toBe("video/mp4");
    expect(result.videoBytes.toString()).toBe("mp4-bytes");
    expect(result.usage.model).toBe("bytedance/seedance-2.5");
    expect(subscribe).toHaveBeenCalledTimes(1);
  });

  it("uses text-to-video when @tags have no stills", async () => {
    const subscribe = vi.fn(async (endpoint: string, options: { input: Record<string, unknown> }) => {
      expect(endpoint).toBe("bytedance/seedance-2.5/text-to-video");
      expect(options.input.prompt).toBe("walks through the lobby with @style lighting");
      expect(options.input).not.toHaveProperty("tags");
      expect(options.input).not.toHaveProperty("elements");
      expect(options.input).not.toHaveProperty("image_urls");
      expect(options.input).not.toHaveProperty("video_urls");
      expect(options.input).not.toHaveProperty("audio_urls");
      expect(options.input.output_format).toBe("mp4");
      return {
        status: "completed",
        request_id: "req-tag-1",
        video: { url: "https://cdn.example.com/tagged.mp4" },
      };
    });
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "https://cdn.example.com/tagged.mp4") {
        return new Response(Buffer.from("tagged-mp4"), { status: 200 });
      }
      throw new Error(`unexpected fetch ${url}`);
    });

    const strategy = new HiggsfieldApiVideoStrategy({
      fetch: fetchImpl as typeof fetch,
      subscribe,
    });
    const result = await strategy.generate({
      ...videoInput,
      prompt: "@BrandHero walks through the lobby with @style lighting",
    });

    expect(result.jobId).toBe("req-tag-1");
  });

  it("promotes named Director characters onto Seedance 2.5 [ImageN] stills", async () => {
    const stills = [
      "data:image/png;base64,YQ==",
      "data:image/png;base64,Yg==",
    ];
    let uploadCount = 0;
    const subscribe = vi.fn(async (endpoint: string, options: { input: Record<string, unknown> }) => {
      expect(endpoint).toBe("bytedance/seedance-2.5/reference-to-video");
      expect(options.input.prompt).toBe("[Image1] and [Image2] in a cafe");
      expect(options.input.image_urls).toEqual([
        "https://cdn.higgsfield.ai/files/sofia.png",
        "https://cdn.higgsfield.ai/files/leo.png",
      ]);
      expect(options.input).not.toHaveProperty("tags");
      expect(options.input).not.toHaveProperty("elements");
      return {
        status: "completed",
        request_id: "req-director-chars",
        video: { url: "https://cdn.example.com/director.mp4" },
      };
    });
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "https://api.higgsfield.ai/files/generate-upload-url") {
        uploadCount += 1;
        const name = uploadCount === 1 ? "sofia" : "leo";
        return jsonResponse({
          public_url: `https://cdn.higgsfield.ai/files/${name}.png`,
          upload_url: `https://bucket.amazonaws.com/${name}.png`,
          upload_headers: { "Content-Type": "image/png" },
        });
      }
      if (url.startsWith("https://bucket.amazonaws.com/")) {
        expect(init?.method).toBe("PUT");
        return new Response(null, { status: 200 });
      }
      if (url === "https://cdn.example.com/director.mp4") {
        return new Response(Buffer.from("director-mp4"), { status: 200 });
      }
      throw new Error(`unexpected fetch ${url}`);
    });

    const strategy = new HiggsfieldApiVideoStrategy({
      fetch: fetchImpl as typeof fetch,
      subscribe,
    });
    const result = await strategy.generate({
      ...videoInput,
      prompt: ensurePromptMentions("sofia and leo in a cafe", ["Sofia", "Leo"]),
      referenceImages: stills,
      referenceAssetNames: ["Sofia", "Leo"],
    });

    expect(result.jobId).toBe("req-director-chars");
    expect(uploadCount).toBe(2);
  });

  it("uploads @tag stills then subscribes to Seedance 2.5 reference-to-video", async () => {
    const still = "data:image/png;base64,YQ==";
    const subscribe = vi.fn(async (
      endpoint: string,
      options: { input: Record<string, unknown>; withPolling?: boolean },
    ) => {
      expect(endpoint).toBe("bytedance/seedance-2.5/reference-to-video");
      expect(options.input.prompt).toBe("[Image1] walks with @style light");
      expect(options.input.image_urls).toEqual([
        "https://cdn.higgsfield.ai/files/mascot.png",
      ]);
      expect(options.input).not.toHaveProperty("video_urls");
      expect(options.input).not.toHaveProperty("audio_urls");
      expect(options.input).not.toHaveProperty("output_format");
      expect(options.withPolling).toBe(true);
      return {
        status: "completed",
        request_id: "req-tag-r2v",
        video: { url: "https://cdn.example.com/tag-r2v.mp4" },
      };
    });
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "https://api.higgsfield.ai/files/generate-upload-url") {
        expect(init?.method).toBe("POST");
        expect(JSON.parse(String(init?.body))).toEqual({ content_type: "image/png" });
        return jsonResponse({
          public_url: "https://cdn.higgsfield.ai/files/mascot.png",
          upload_url: "https://bucket.amazonaws.com/mascot.png",
          upload_headers: {
            "Content-Type": "image/png",
            "x-amz-tagging": "retention=temporary",
          },
        });
      }
      if (url === "https://bucket.amazonaws.com/mascot.png") {
        expect(init?.method).toBe("PUT");
        expect(init?.headers).toEqual({
          "Content-Type": "image/png",
          "x-amz-tagging": "retention=temporary",
        });
        return new Response(null, { status: 200 });
      }
      if (url === "https://cdn.example.com/tag-r2v.mp4") {
        return new Response(Buffer.from("tag-r2v-mp4"), { status: 200 });
      }
      throw new Error(`unexpected fetch ${url}`);
    });

    const strategy = new HiggsfieldApiVideoStrategy({
      fetch: fetchImpl as typeof fetch,
      subscribe,
    });
    const result = await strategy.generate({
      ...videoInput,
      prompt: "@mascot walks with @style light",
      referenceImages: [still],
      referenceAssetNames: ["mascot"],
    });

    expect(result.jobId).toBe("req-tag-r2v");
    expect(subscribe).toHaveBeenCalledTimes(1);
  });

  it("switches to reference-to-video with stills and [ImageN]", async () => {
    const still = "https://cdn.example.com/hero.jpeg";
    const subscribe = vi.fn(async (endpoint: string, options: { input: Record<string, unknown> }) => {
      expect(endpoint).toBe("bytedance/seedance-2.5/reference-to-video");
      expect(options.input.image_urls).toEqual([still]);
      expect(options.input).not.toHaveProperty("video_urls");
      expect(options.input).not.toHaveProperty("audio_urls");
      expect(options.input.prompt).toContain("[Image1] walks");
      expect(options.input.prompt).not.toContain("[Image1]=hero");
      expect(options.input.prompt).not.toContain("@hero");
      expect(options.input).not.toHaveProperty("output_format");
      expect(options.input).not.toHaveProperty("tags");
      expect(options.input).not.toHaveProperty("elements");
      return {
        status: "completed",
        request_id: "req-still-1",
        video: { url: "https://cdn.example.com/still-out.mp4" },
      };
    });
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "https://cdn.example.com/still-out.mp4") {
        return new Response(Buffer.from("still-mp4"), { status: 200 });
      }
      throw new Error(`unexpected fetch ${url}`);
    });

    const strategy = new HiggsfieldApiVideoStrategy({
      fetch: fetchImpl as typeof fetch,
      subscribe,
    });
    const result = await strategy.generate({
      ...videoInput,
      prompt: `@hero walks ${still}`,
    });

    expect(result.jobId).toBe("req-still-1");
  });

  it("uploads data URL stills and binds @tags onto reference-to-video", async () => {
    const stills = [
      "data:image/png;base64,YQ==",
      "data:image/png;base64,Yg==",
      "data:image/png;base64,Yw==",
      "data:image/png;base64,ZA==",
    ];
    const names = ["logo", "pattern", "product", "mascot"];
    let uploadCount = 0;
    const subscribe = vi.fn(async (endpoint: string, options: { input: Record<string, unknown> }) => {
      expect(endpoint).toBe("bytedance/seedance-2.5/reference-to-video");
      expect(options.input.prompt).toBe("[Image4] walks with @style light");
      expect(options.input.image_urls).toEqual([
        "https://cdn.higgsfield.ai/files/still-1.png",
        "https://cdn.higgsfield.ai/files/still-2.png",
        "https://cdn.higgsfield.ai/files/still-3.png",
        "https://cdn.higgsfield.ai/files/still-4.png",
      ]);
      expect(options.input).not.toHaveProperty("audio_urls");
      expect(options.input).not.toHaveProperty("video_urls");
      expect(options.input).not.toHaveProperty("output_format");
      return {
        status: "completed",
        request_id: "req-r2v-named",
        video: { url: "https://cdn.example.com/named-out.mp4" },
      };
    });
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "https://api.higgsfield.ai/files/generate-upload-url") {
        uploadCount += 1;
        return jsonResponse({
          public_url: `https://cdn.higgsfield.ai/files/still-${uploadCount}.png`,
          upload_url: `https://bucket.amazonaws.com/still-${uploadCount}.png`,
          upload_headers: {
            "Content-Type": "image/png",
            "x-amz-tagging": "retention=temporary",
          },
        });
      }
      if (url.startsWith("https://bucket.amazonaws.com/still-")) {
        expect(init?.method).toBe("PUT");
        expect(init?.headers).toEqual({
          "Content-Type": "image/png",
          "x-amz-tagging": "retention=temporary",
        });
        return new Response(null, { status: 200 });
      }
      if (url === "https://cdn.example.com/named-out.mp4") {
        return new Response(Buffer.from("named-mp4"), { status: 200 });
      }
      throw new Error(`unexpected fetch ${url}`);
    });

    const strategy = new HiggsfieldApiVideoStrategy({
      fetch: fetchImpl as typeof fetch,
      subscribe,
    });
    const result = await strategy.generate({
      ...videoInput,
      prompt: "@mascot walks with @style light",
      referenceImages: stills,
      referenceAssetNames: names,
    });

    expect(result.jobId).toBe("req-r2v-named");
    expect(uploadCount).toBe(4);
  });

  it("passes a video URL on Seedance 2.5 reference-to-video", async () => {
    const subscribe = vi.fn(async (endpoint: string, options: { input: Record<string, unknown> }) => {
      expect(endpoint).toBe("bytedance/seedance-2.5/reference-to-video");
      expect(options.input.video_urls).toEqual(["https://cdn.example.com/ref.mp4"]);
      expect(options.input).not.toHaveProperty("image_urls");
      expect(options.input).not.toHaveProperty("audio_urls");
      expect(options.input).not.toHaveProperty("output_format");
      expect(options.input.prompt).not.toContain("@Name");
      return {
        status: "completed",
        request_id: "req-ref-1",
        video: { url: "https://cdn.example.com/ref-out.mp4" },
      };
    });
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "https://cdn.example.com/ref-out.mp4") {
        return new Response(Buffer.from("ref-mp4"), { status: 200 });
      }
      throw new Error(`unexpected fetch ${url}`);
    });

    const strategy = new HiggsfieldApiVideoStrategy({
      fetch: fetchImpl as typeof fetch,
      subscribe,
    });
    const result = await strategy.generate({
      ...videoInput,
      prompt: "continue this motion https://cdn.example.com/ref.mp4",
    });

    expect(result.jobId).toBe("req-ref-1");
  });

  it("passes prompt audio URLs on Seedance 2.5 reference-to-video", async () => {
    const subscribe = vi.fn(async (endpoint: string, options: { input: Record<string, unknown> }) => {
      expect(endpoint).toBe("bytedance/seedance-2.5/reference-to-video");
      expect(options.input.audio_urls).toEqual(["https://cdn.example.com/voice.mp3"]);
      expect(options.input).not.toHaveProperty("image_urls");
      expect(options.input).not.toHaveProperty("video_urls");
      expect(options.input.generate_audio).toBe(true);
      return {
        status: "completed",
        request_id: "req-audio-1",
        video: { url: "https://cdn.example.com/audio-out.mp4" },
      };
    });
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "https://cdn.example.com/audio-out.mp4") {
        return new Response(Buffer.from("audio-mp4"), { status: 200 });
      }
      throw new Error(`unexpected fetch ${url}`);
    });

    const strategy = new HiggsfieldApiVideoStrategy({
      fetch: fetchImpl as typeof fetch,
      subscribe,
    });
    const result = await strategy.generate({
      ...videoInput,
      prompt: "speak over https://cdn.example.com/voice.mp3",
    });

    expect(result.jobId).toBe("req-audio-1");
  });
});

describe.skip("Higgsfield MCP video strategy (transport removed)", () => {
  const snapshot: Record<string, string | undefined> = {};

  beforeEach(() => {
    snapshot.HF_CREDENTIALS = process.env.HF_CREDENTIALS;
    snapshot.HF_MCP_ACCESS_TOKEN = process.env.HF_MCP_ACCESS_TOKEN;
    snapshot.HF_MCP_URL = process.env.HF_MCP_URL;
    snapshot.VIDEO_PROVIDER = process.env.VIDEO_PROVIDER;
    snapshot.HIGGSFIELD_TRANSPORT = process.env.HIGGSFIELD_TRANSPORT;
    snapshot.AI_MODEL_VIDEO = process.env.AI_MODEL_VIDEO;
    process.env.HF_CREDENTIALS = "hf-id:hf-secret";
    process.env.HF_MCP_ACCESS_TOKEN = "test-mcp-token";
    process.env.HF_MCP_URL = "https://mcp.higgsfield.ai/mcp";
    process.env.VIDEO_PROVIDER = "higgsfield";
    process.env.HIGGSFIELD_TRANSPORT = "mcp";
    process.env.AI_MODEL_VIDEO = "seedance_2_5";
  });

  afterEach(() => {
    if (snapshot.HF_CREDENTIALS === undefined) delete process.env.HF_CREDENTIALS;
    else process.env.HF_CREDENTIALS = snapshot.HF_CREDENTIALS;
    if (snapshot.HF_MCP_ACCESS_TOKEN === undefined) delete process.env.HF_MCP_ACCESS_TOKEN;
    else process.env.HF_MCP_ACCESS_TOKEN = snapshot.HF_MCP_ACCESS_TOKEN;
    if (snapshot.HF_MCP_URL === undefined) delete process.env.HF_MCP_URL;
    else process.env.HF_MCP_URL = snapshot.HF_MCP_URL;
    if (snapshot.VIDEO_PROVIDER === undefined) delete process.env.VIDEO_PROVIDER;
    else process.env.VIDEO_PROVIDER = snapshot.VIDEO_PROVIDER;
    if (snapshot.HIGGSFIELD_TRANSPORT === undefined) {
      delete process.env.HIGGSFIELD_TRANSPORT;
    } else {
      process.env.HIGGSFIELD_TRANSPORT = snapshot.HIGGSFIELD_TRANSPORT;
    }
    if (snapshot.AI_MODEL_VIDEO === undefined) delete process.env.AI_MODEL_VIDEO;
    else process.env.AI_MODEL_VIDEO = snapshot.AI_MODEL_VIDEO;
  });

  it("prefers a Seedance text-to-video MCP tool", () => {
    expect(
      pickVideoTool(
        [
          { name: "generate_image", description: "Create a still" },
          {
            name: "generate_video",
            description: "bytedance/seedance-2.5/text-to-video",
          },
        ],
        "bytedance/seedance-2.5",
        "bytedance/seedance-2.5/text-to-video",
      ),
    ).toBe("generate_video");
  });

  it("prefers an image MCP tool for graphic generation", () => {
    expect(
      pickImageTool(
        [
          { name: "generate_video", description: "bytedance/seedance-2.5" },
          {
            name: "generate_image",
            description: "gpt_image_2_6 GPT Image 2.6",
          },
        ],
        "gpt_image_2_6",
        "gpt_image_2_6",
      ),
    ).toBe("generate_image");
  });

  it("initializes MCP, calls the video tool, and downloads the returned mp4", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      if (url === "https://mcp.higgsfield.ai/mcp") {
        if (body.method === "initialize") {
          return jsonResponse(
            { jsonrpc: "2.0", id: body.id, result: { protocolVersion: "2025-03-26" } },
            { headers: { "mcp-session-id": "sess-1", "Content-Type": "application/json" } },
          );
        }
        if (body.method === "notifications/initialized") {
          return new Response(null, { status: 204 });
        }
        if (body.method === "tools/list") {
          return jsonResponse({
            jsonrpc: "2.0",
            id: body.id,
            result: {
              tools: [
                {
                  name: "generate_video",
                  description: "bytedance/seedance-2.5/text-to-video",
                },
              ],
            },
          });
        }
        if (body.method === "tools/call") {
          expect(body.params.name).toBe("generate_video");
          expect(body.params.arguments).toMatchObject({
            prompt: videoInput.prompt,
            duration: 5,
            resolution: "480p",
            endpoint: "bytedance/seedance-2.5/text-to-video",
            output_format: "mp4",
            generate_audio: true,
          });
          expect(body.params.arguments).not.toHaveProperty("audio_urls");
          return jsonResponse({
            jsonrpc: "2.0",
            id: body.id,
            result: {
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    status: "completed",
                    request_id: "mcp-req-1",
                    video: { url: "https://cdn.example.com/mcp.mp4" },
                  }),
                },
              ],
            },
          });
        }
      }
      if (url === "https://cdn.example.com/mcp.mp4") {
        return new Response(Buffer.from("mcp-mp4"), { status: 200 });
      }
      throw new Error(`unexpected fetch ${url} ${JSON.stringify(body)}`);
    });

    const strategy = new HiggsfieldMcpVideoStrategy({
      fetch: fetchImpl as typeof fetch,
      pollIntervalMs: 0,
    });
    const result = await strategy.generate(videoInput);

    expect(result.jobId).toBe("mcp-req-1");
    expect(result.videoBytes.toString()).toBe("mcp-mp4");
  });

  it("keeps MCP workspace @tags and binds local stills onto reference-to-video", async () => {
    const still = "data:image/png;base64,YQ==";
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body =
        url === "https://mcp.higgsfield.ai/mcp" && init?.body
          ? JSON.parse(String(init.body))
          : {};
      if (url === "https://api.higgsfield.ai/files/generate-upload-url") {
        return jsonResponse({
          public_url: "https://cdn.higgsfield.ai/files/mascot.png",
          upload_url: "https://bucket.amazonaws.com/mascot.png",
          upload_headers: { "Content-Type": "image/png" },
        });
      }
      if (url === "https://bucket.amazonaws.com/mascot.png") {
        return new Response(null, { status: 200 });
      }
      if (url === "https://mcp.higgsfield.ai/mcp") {
        if (body.method === "initialize") {
          return jsonResponse(
            { jsonrpc: "2.0", id: body.id, result: { protocolVersion: "2025-03-26" } },
            { headers: { "mcp-session-id": "sess-tag", "Content-Type": "application/json" } },
          );
        }
        if (body.method === "notifications/initialized") {
          return new Response(null, { status: 204 });
        }
        if (body.method === "tools/list") {
          return jsonResponse({
            jsonrpc: "2.0",
            id: body.id,
            result: {
              tools: [
                {
                  name: "generate_video",
                  description: "bytedance/seedance-2.5/reference-to-video",
                },
              ],
            },
          });
        }
        if (body.method === "tools/call") {
          expect(body.params.arguments.prompt).toBe(
            "[Image1] walks with @BrandHero and @style light",
          );
          expect(body.params.arguments.image_urls).toEqual([
            "https://cdn.higgsfield.ai/files/mascot.png",
          ]);
          expect(body.params.arguments).not.toHaveProperty("tags");
          expect(body.params.arguments).not.toHaveProperty("elements");
          return jsonResponse({
            jsonrpc: "2.0",
            id: body.id,
            result: {
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    status: "completed",
                    request_id: "mcp-tag-1",
                    video: { url: "https://cdn.example.com/mcp-tag.mp4" },
                  }),
                },
              ],
            },
          });
        }
      }
      if (url === "https://cdn.example.com/mcp-tag.mp4") {
        return new Response(Buffer.from("mcp-tag-mp4"), { status: 200 });
      }
      throw new Error(`unexpected fetch ${url} ${JSON.stringify(body)}`);
    });

    const strategy = new HiggsfieldMcpVideoStrategy({
      fetch: fetchImpl as typeof fetch,
      pollIntervalMs: 0,
    });
    const result = await strategy.generate({
      ...videoInput,
      prompt: "@mascot walks with @BrandHero and @style light",
      referenceImages: [still],
      referenceAssetNames: ["mascot"],
    });

    expect(result.jobId).toBe("mcp-tag-1");
  });

  it("surfaces initialize JSON-RPC errors as higgsfield_mcp", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(
        { jsonrpc: "2.0", id: 1, error: { code: -32000 } },
        { status: 401 },
      ),
    );
    const strategy = new HiggsfieldMcpVideoStrategy({
      fetch: fetchImpl as typeof fetch,
    });
    const error = await strategy.generate(videoInput).catch((reason: unknown) => reason);
    expect(isHiggsfieldMcpHandshakeError(error)).toBe(true);
    expect(error).toMatchObject({
      name: "DomainError",
      code: "higgsfield_mcp",
    });
    expect(String(error)).toContain("initialize failed");
    expect(String(error)).toContain('{"code":-32000}');
  });

  it("sends the MCP bearer token and keeps a 401 on the MCP transport", async () => {
    const subscribe = vi.fn();
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = init?.headers as Record<string, string>;
      if (url === "https://mcp.higgsfield.ai/mcp") {
        expect(headers.Authorization).toBe("Bearer test-mcp-token");
        return jsonResponse(
          { error: "Unauthorized" },
          { status: 401 },
        );
      }
      throw new Error(`unexpected fetch ${url}`);
    });

    const error = await generateVideo(videoInput, {
      fetch: fetchImpl as typeof fetch,
      subscribe,
    }).catch((reason: unknown) => reason);

    expect(isHiggsfieldMcpHandshakeError(error)).toBe(true);
    expect(String(error)).toContain("higgsfield auth login");
    expect(subscribe).not.toHaveBeenCalled();
  });
});

describe("Higgsfield file upload", () => {
  const snapshot: Record<string, string | undefined> = {};

  beforeEach(() => {
    snapshot.HF_CREDENTIALS = process.env.HF_CREDENTIALS;
    process.env.HF_CREDENTIALS = "hf-id:hf-secret";
  });

  afterEach(() => {
    if (snapshot.HF_CREDENTIALS === undefined) delete process.env.HF_CREDENTIALS;
    else process.env.HF_CREDENTIALS = snapshot.HF_CREDENTIALS;
  });

  it("PUTs stills with all upload_headers and without Authorization", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "https://api.higgsfield.ai/files/generate-upload-url") {
        expect(init?.method).toBe("POST");
        expect((init?.headers as Record<string, string>).Authorization).toBe(
          "Key hf-id:hf-secret",
        );
        expect(JSON.parse(String(init?.body))).toEqual({ content_type: "image/jpeg" });
        return jsonResponse({
          public_url: "https://cdn.higgsfield.ai/files/still.jpeg",
          upload_url: "https://bucket.amazonaws.com/still.jpeg",
          upload_headers: {
            "Content-Type": "image/jpeg",
            "x-amz-tagging": "retention=temporary",
          },
        });
      }
      if (url === "https://bucket.amazonaws.com/still.jpeg") {
        expect(init?.method).toBe("PUT");
        expect(init?.headers).toEqual({
          "Content-Type": "image/jpeg",
          "x-amz-tagging": "retention=temporary",
        });
        expect(init?.headers).not.toHaveProperty("Authorization");
        return new Response(null, { status: 200 });
      }
      throw new Error(`unexpected fetch ${url}`);
    });

    await expect(
      uploadHiggsfieldFile({
        bytes: Buffer.from("jpeg"),
        contentType: "image/jpeg",
        fetchImpl: fetchImpl as typeof fetch,
      }),
    ).resolves.toBe("https://cdn.higgsfield.ai/files/still.jpeg");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("identifies a Cloudflare rejection as an image reference upload failure", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response("<html>Cloudflare challenge</html>", { status: 403 }),
    );

    await expect(
      uploadHiggsfieldFile({
        bytes: Buffer.from("png"),
        contentType: "image/png",
        fetchImpl: fetchImpl as typeof fetch,
      }),
    ).rejects.toThrow(
      "Higgsfield image reference upload failed: Higgsfield request failed with status 403",
    );
  });

  it("downscales oversized stills before Higgsfield upload", async () => {
    const big = await sharp({
      create: {
        width: 3000,
        height: 4500,
        channels: 3,
        background: { r: 40, g: 90, b: 140 },
      },
    })
      .png()
      .toBuffer();

    const fitted = await fitHiggsfieldStillBytes({
      bytes: big,
      contentType: "image/png",
    });
    const metadata = await sharp(fitted.bytes).metadata();

    expect(fitted.contentType).toBe("image/jpeg");
    expect(metadata.width).toBeLessThanOrEqual(2048);
    expect(metadata.height).toBeLessThanOrEqual(2048);
  });
});

describe("OpenRouter video strategy", () => {
  it("submits an async job and downloads unsigned mp4 content", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "https://openrouter.ai/api/v1/videos" && init?.method === "POST") {
        return jsonResponse({
          id: "or-job-1",
          polling_url: "https://openrouter.ai/api/v1/videos/or-job-1",
          status: "in_progress",
        });
      }
      if (url === "https://openrouter.ai/api/v1/videos/or-job-1") {
        return jsonResponse({
          id: "or-job-1",
          status: "completed",
          unsigned_urls: ["https://cdn.example.com/or.mp4"],
        });
      }
      if (url === "https://cdn.example.com/or.mp4") {
        return new Response(Buffer.from("or-mp4"), { status: 200 });
      }
      throw new Error(`unexpected fetch ${url}`);
    });

    const strategy = new OpenRouterVideoStrategy({
      fetch: fetchImpl as typeof fetch,
      pollIntervalMs: 0,
    });
    const result = await strategy.generate(videoInput);

    expect(result.jobId).toBe("or-job-1");
    expect(result.videoBytes.toString()).toBe("or-mp4");
  });
});

describe.skip("Higgsfield MCP access token (transport removed)", () => {
  const snapshot: Record<string, string | undefined> = {};
  let directory = "";

  beforeEach(() => {
    snapshot.HF_MCP_ACCESS_TOKEN = process.env.HF_MCP_ACCESS_TOKEN;
    snapshot.HF_MCP_CREDENTIALS_PATH = process.env.HF_MCP_CREDENTIALS_PATH;
    delete process.env.HF_MCP_ACCESS_TOKEN;
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "hf-mcp-"));
    process.env.HF_MCP_CREDENTIALS_PATH = path.join(directory, "credentials.json");
  });

  afterEach(() => {
    if (snapshot.HF_MCP_ACCESS_TOKEN === undefined) delete process.env.HF_MCP_ACCESS_TOKEN;
    else process.env.HF_MCP_ACCESS_TOKEN = snapshot.HF_MCP_ACCESS_TOKEN;
    if (snapshot.HF_MCP_CREDENTIALS_PATH === undefined) {
      delete process.env.HF_MCP_CREDENTIALS_PATH;
    } else {
      process.env.HF_MCP_CREDENTIALS_PATH = snapshot.HF_MCP_CREDENTIALS_PATH;
    }
    fs.rmSync(directory, { recursive: true, force: true });
  });

  it("asks for a bearer token when the API key is the only credential", async () => {
    const fetchImpl = vi.fn();
    const error = await resolveHiggsfieldMcpAccessToken(
      fetchImpl as typeof fetch,
    ).catch((reason: unknown) => reason);

    expect(error).toMatchObject({ code: "higgsfield_mcp" });
    expect(String(error)).toContain("higgsfield auth login");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("uses a current CLI access token", async () => {
    fs.writeFileSync(
      process.env.HF_MCP_CREDENTIALS_PATH!,
      JSON.stringify({
        access_token: "cli-access",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
      }),
    );
    const fetchImpl = vi.fn();

    await expect(resolveHiggsfieldMcpAccessToken(fetchImpl as typeof fetch)).resolves.toBe(
      "cli-access",
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("refreshes an expired CLI token and stores the new access token", async () => {
    const filePath = process.env.HF_MCP_CREDENTIALS_PATH!;
    fs.writeFileSync(
      filePath,
      JSON.stringify({
        auth_version: 2,
        access_token: "expired-access",
        refresh_token: "refresh-1",
        expires_at: 1_700_000_000,
        token_type: "bearer",
      }),
    );
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toBe("https://clerk.higgsfield.ai/oauth/token");
      return jsonResponse({
        access_token: "refreshed-access",
        refresh_token: "refresh-2",
        expires_in: 3600,
        token_type: "Bearer",
      });
    });

    await expect(resolveHiggsfieldMcpAccessToken(fetchImpl as typeof fetch)).resolves.toBe(
      "refreshed-access",
    );
    const stored = JSON.parse(fs.readFileSync(filePath, "utf8")) as {
      access_token: string;
      refresh_token: string;
      auth_version: number;
    };
    expect(stored.access_token).toBe("refreshed-access");
    expect(stored.refresh_token).toBe("refresh-2");
    expect(stored.auth_version).toBe(2);
  });

  it("prefers HF_MCP_ACCESS_TOKEN over the CLI credentials file", async () => {
    process.env.HF_MCP_ACCESS_TOKEN = "env-access";
    fs.writeFileSync(
      process.env.HF_MCP_CREDENTIALS_PATH!,
      JSON.stringify({ access_token: "cli-access" }),
    );
    const fetchImpl = vi.fn();

    await expect(resolveHiggsfieldMcpAccessToken(fetchImpl as typeof fetch)).resolves.toBe(
      "env-access",
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("reads the login user's Higgsfield credentials when the server home is root", () => {
    expect(
      higgsfieldMcpCredentialCandidates({
        env: { HOME: "/root", SUDO_USER: "kanoon", NODE_ENV: "test" },
        homedir: "/root",
        cwd: "/root",
        homeForUser: () => "/home/kanoon",
      }),
    ).toEqual([
      "/root/.config/higgsfield/credentials.json",
      "/home/kanoon/.config/higgsfield/credentials.json",
    ]);
  });
});
