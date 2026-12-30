import "server-only";
import { requireGuestExecution } from "@/features/provider-settings/runtime";

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { DomainError } from "@/lib/errors";
import { higgsfieldMcpCredentialCandidates } from "@/lib/video/higgsfield-mcp-auth";
import { fitSeedreamReferenceBytes } from "@/lib/image/reference-fit";
import { logServerInfo } from "@/lib/logging/server";
import { parseHiggsfieldDataUrl } from "@/lib/video/prompt-tags";

export const HIGGSFIELD_SEEDREAM_JOB_TYPE = "seedream_v5_pro";
export const HIGGSFIELD_GPT_IMAGE_JOB_TYPE = "gpt_image_2_6";

const CLI_WAIT_MS = 10 * 60 * 1000;

const SEEDREAM_RESOLUTIONS = new Set(["1k", "1.5k", "2k"]);
const SEEDREAM_ASPECT_RATIOS = new Set([
  "1:1",
  "4:3",
  "3:4",
  "16:9",
  "9:16",
  "3:2",
  "2:3",
  "21:9",
]);

export function seedreamJobRank(jobType: string): number | null {
  const match = jobType
    .trim()
    .toLowerCase()
    .match(/seedream[_-](?:v)?(\d+)(?:[._](\d+))?(?:[_-](pro|flash|lite))?/);
  if (!match) return null;
  const major = Number(match[1]);
  const minor = match[2] ? Number(match[2]) : 0;
  const tier = match[3] === "pro" ? 3 : match[3] === "lite" ? 1 : 2;
  return major * 1_000 + minor * 10 + tier;
}

export function seedreamJobTypesFromCatalog(payload: unknown): string[] {
  if (!Array.isArray(payload)) return [];
  return payload.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const jobType = (item as { job_type?: unknown }).job_type;
    return typeof jobType === "string" && /seedream/i.test(jobType) ? [jobType] : [];
  });
}

export function latestSeedreamJobType(jobTypes: readonly string[]): string {
  let best = HIGGSFIELD_SEEDREAM_JOB_TYPE;
  let bestRank = seedreamJobRank(best) ?? 0;
  for (const jobType of jobTypes) {
    const rank = seedreamJobRank(jobType);
    if (rank != null && rank > bestRank) {
      best = jobType;
      bestRank = rank;
    }
  }
  return best;
}

export function higgsfieldSeedreamCliArgs({
  prompt,
  referencePaths = [],
  resolution = "2k",
  aspectRatio,
  jobType = HIGGSFIELD_SEEDREAM_JOB_TYPE,
}: {
  prompt: string;
  referencePaths?: string[];
  resolution?: string;
  aspectRatio?: string;
  jobType?: string;
}): string[] {
  const args = [
    "generate",
    "create",
    jobType,
    "--prompt",
    prompt,
    "--resolution",
    SEEDREAM_RESOLUTIONS.has(resolution) ? resolution : "2k",
  ];
  if (aspectRatio && SEEDREAM_ASPECT_RATIOS.has(aspectRatio)) {
    args.push("--aspect-ratio", aspectRatio);
  }
  args.push("--json", "--wait", "--wait-timeout", "10m");
  for (const referencePath of referencePaths.slice(0, 10)) {
    args.push("--image-references", referencePath);
  }
  return args;
}

const GPT_IMAGE_RESOLUTIONS = new Set(["1k", "2k", "4k"]);
const GPT_IMAGE_ASPECT_RATIOS = new Set([
  "auto",
  "1:1",
  "3:2",
  "2:3",
  "4:3",
  "3:4",
  "4:5",
  "5:4",
  "16:9",
  "9:16",
  "21:9",
]);
const GPT_IMAGE_QUALITIES = new Set(["auto", "low", "medium", "high", "xhigh", "max"]);

export function higgsfieldGptImageCliArgs({
  prompt,
  referencePaths = [],
  resolution = "2k",
  aspectRatio,
  quality,
  jobType = HIGGSFIELD_GPT_IMAGE_JOB_TYPE,
}: {
  prompt: string;
  referencePaths?: string[];
  resolution?: string;
  aspectRatio?: string;
  quality?: string;
  jobType?: string;
}): string[] {
  const args = [
    "generate",
    "create",
    jobType,
    "--prompt",
    prompt,
    "--resolution",
    GPT_IMAGE_RESOLUTIONS.has(resolution) ? resolution : "2k",
  ];
  if (aspectRatio && GPT_IMAGE_ASPECT_RATIOS.has(aspectRatio)) {
    args.push("--aspect-ratio", aspectRatio);
  }
  if (quality && GPT_IMAGE_QUALITIES.has(quality)) {
    args.push("--quality", quality);
  }
  args.push("--json", "--wait", "--wait-timeout", "10m");
  for (const referencePath of referencePaths.slice(0, 10)) {
    args.push("--image-references", referencePath);
  }
  return args;
}

export function higgsfieldCliHome(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const credentials = higgsfieldMcpCredentialCandidates({ env }).find((file) =>
    fs.existsSync(file),
  );
  if (!credentials) return undefined;
  const suffix = path.join(".config", "higgsfield", "credentials.json");
  const normalized = path.resolve(credentials);
  if (!normalized.endsWith(suffix)) return undefined;
  const home = normalized.slice(0, -suffix.length).replace(/\/$/, "");
  return home || undefined;
}

export function parseHiggsfieldCliJson(stdout: string): unknown {
  const trimmed = stdout.trim();
  if (!trimmed) {
    throw new DomainError(
      "higgsfield_request",
      "Higgsfield CLI did not return a Seedream result.",
    );
  }
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    const objectStart = trimmed.indexOf("{");
    const arrayStart = trimmed.indexOf("[");
    const start =
      objectStart === -1
        ? arrayStart
        : arrayStart === -1
          ? objectStart
          : Math.min(objectStart, arrayStart);
    if (start < 0) {
      throw new DomainError(
        "higgsfield_request",
        "Higgsfield CLI did not return a Seedream result.",
      );
    }
    return JSON.parse(trimmed.slice(start)) as unknown;
  }
}

export function higgsfieldCliFailureMessage(detail: string, code: number | null): string {
  if (detail.includes("not_enough_credits")) {
    return "Seedream 5.0 Pro could not run because this Higgsfield workspace is out of monthly credits.";
  }
  return detail || `Higgsfield CLI exited with status ${code}.`;
}

export function higgsfieldCliImageUrl(payload: unknown): string {
  const jobs = Array.isArray(payload) ? payload : [payload];
  for (const job of jobs) {
    if (!job || typeof job !== "object") continue;
    const record = job as Record<string, unknown>;
    for (const key of ["result_url", "min_result_url"]) {
      const value = record[key];
      if (typeof value === "string" && /^https?:\/\//i.test(value.trim())) {
        return value.trim();
      }
    }
  }
  throw new DomainError(
    "higgsfield_request",
    "Higgsfield CLI did not return a Seedream image URL.",
  );
}

export function higgsfieldCliEnv(
  env: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  // Seedream lives on the Higgsfield app catalog, not api.higgsfield.ai.
  const next: NodeJS.ProcessEnv = { ...env };
  delete next.HIGGSFIELD_API_URL;
  const home = higgsfieldCliHome(env);
  if (home) next.HOME = home;
  return next;
}

let cachedSeedreamJob: { jobType: string; expiresAt: number } | null = null;

export async function resolveLatestSeedreamJobType(): Promise<string> {
  if (cachedSeedreamJob && cachedSeedreamJob.expiresAt > Date.now()) {
    return cachedSeedreamJob.jobType;
  }
  try {
    const stdout = await runHiggsfieldCli([
      "model",
      "list",
      "--image",
      "--json",
    ]);
    const jobType = latestSeedreamJobType(
      seedreamJobTypesFromCatalog(parseHiggsfieldCliJson(stdout)),
    );
    cachedSeedreamJob = { jobType, expiresAt: Date.now() + 10 * 60 * 1000 };
    return jobType;
  } catch {
    return HIGGSFIELD_SEEDREAM_JOB_TYPE;
  }
}

export async function runHiggsfieldCli(
  args: string[],
  env: NodeJS.ProcessEnv = higgsfieldCliEnv(),
  product = "Seedream",
): Promise<string> {
  await requireGuestExecution();
  return new Promise((resolve, reject) => {
    const child = spawn("higgsfield", args, {
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(
        new DomainError(
          "higgsfield_request",
          `Higgsfield ${product} generation timed out.`,
        ),
      );
    }, CLI_WAIT_MS);
    child.on("error", (error: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      if (error.code === "ENOENT") {
        reject(
          new DomainError(
            "higgsfield_request",
            `${product} uses the Higgsfield CLI. Install the higgsfield CLI and run higgsfield auth login.`,
          ),
        );
        return;
      }
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        const detail = stderr.trim() || stdout.trim();
        reject(
          new DomainError(
            "higgsfield_request",
            higgsfieldCliFailureMessage(detail, code),
          ),
        );
        return;
      }
      resolve(stdout);
    });
  });
}

export async function writeHiggsfieldCliReferences(
  stills: Array<{ id: string; source: string }>,
): Promise<{ directory: string; paths: string[] }> {
  const directory = await fs.promises.mkdtemp(
    path.join(os.tmpdir(), "seedream-"),
  );
  const paths: string[] = [];
  for (const [index, still] of stills.entries()) {
    const parsed = parseHiggsfieldDataUrl(still.source);
    if (!parsed) continue;
    const fitted = await fitSeedreamReferenceBytes(parsed.bytes);
    const contentType = fitted.resized ? fitted.contentType : parsed.contentType;
    if (fitted.resized) {
      logServerInfo({
        label: "[image] higgsfield seedream reference resized",
        metadata: {
          id: still.id,
          width: fitted.width,
          height: fitted.height,
          pixels: fitted.width * fitted.height,
        },
      });
    }
    const extension =
      contentType === "image/jpeg"
        ? "jpg"
        : contentType === "image/webp"
          ? "webp"
          : "png";
    const filePath = path.join(directory, `${index + 1}.${extension}`);
    await fs.promises.writeFile(filePath, fitted.resized ? fitted.bytes : parsed.bytes);
    paths.push(filePath);
  }
  return { directory, paths };
}

export async function runHiggsfieldSeedreamJob({
  prompt,
  stills,
  resolution,
  aspectRatio,
  jobType,
}: {
  prompt: string;
  stills: Array<{ id: string; source: string }>;
  resolution?: string;
  aspectRatio?: string;
  jobType?: string;
}): Promise<string> {
  const resolvedJobType = jobType ?? (await resolveLatestSeedreamJobType());
  const written = await writeHiggsfieldCliReferences(stills.slice(0, 10));
  try {
    const stdout = await runHiggsfieldCli(
      higgsfieldSeedreamCliArgs({
        prompt,
        referencePaths: written.paths,
        resolution,
        aspectRatio,
        jobType: resolvedJobType,
      }),
    );
    return higgsfieldCliImageUrl(parseHiggsfieldCliJson(stdout));
  } finally {
    await fs.promises.rm(written.directory, { recursive: true, force: true });
  }
}

export async function runHiggsfieldGptImageJob({
  prompt,
  stills,
  resolution,
  aspectRatio,
  quality,
  jobType = HIGGSFIELD_GPT_IMAGE_JOB_TYPE,
}: {
  prompt: string;
  stills: Array<{ id: string; source: string }>;
  resolution?: string;
  aspectRatio?: string;
  quality?: string;
  jobType?: string;
}): Promise<string> {
  const written = await writeHiggsfieldCliReferences(stills.slice(0, 10));
  try {
    const stdout = await runHiggsfieldCli(
      higgsfieldGptImageCliArgs({
        prompt,
        referencePaths: written.paths,
        resolution,
        aspectRatio,
        quality,
        jobType,
      }),
      higgsfieldCliEnv(),
      "GPT Image 2.6",
    );
    return higgsfieldCliImageUrl(parseHiggsfieldCliJson(stdout));
  } finally {
    await fs.promises.rm(written.directory, { recursive: true, force: true });
  }
}
