import { backendProviderFetch } from "@/lib/backend/provider-fetch";
import "server-only";

import { DomainError, isDomainErrorWithCode } from "@/lib/errors";
import { logServerError, logServerInfo } from "@/lib/logging/server";
import {
  computeVideoCostCents,
  coerceVideoDurationSeconds,
  coerceVideoModel,
  coerceVideoQuality,
  DEFAULT_VIDEO_DURATION_SECONDS,
  providerCostCents,
} from "@/lib/openrouter/models";
import { downloadVideoBytes } from "@/lib/video/download";
import { publicDnsFetch } from "@/lib/net/public-dns";
import { HIGGSFIELD_MCP_AUTH_MESSAGE } from "@/lib/video/higgsfield-mcp-auth";
import {
  assertHiggsfieldTerminalSuccess,
  getHiggsfieldAuthHeaders,
  getHiggsfieldMcpAuthHeaders,
  getHiggsfieldMcpUrl,
  HIGGSFIELD_TERMINAL_STATUSES,
  higgsfieldErrorMessage,
  higgsfieldStatusUrl,
  parseHiggsfieldRequest,
  prepareHiggsfieldSubscribeJob,
  type HiggsfieldRequest,
} from "@/lib/video/higgsfield";
import {
  HIGGSFIELD_POLL_TIMEOUT_MS,
  VIDEO_POLL_INTERVAL_MS,
  nextPollDelay,
  sleep as defaultSleep,
} from "@/lib/video/poll";
import type {
  GenerateVideoInput,
  GenerateVideoResult,
  VideoStrategyDeps,
} from "@/lib/video/types";

type JsonRpcError = {
  code?: number;
  message?: string;
};

type JsonRpcResponse = {
  result?: unknown;
  error?: JsonRpcError;
};

type McpTool = {
  name: string;
  description?: string;
};

type McpContentItem = {
  type?: string;
  text?: string;
  uri?: string;
  resource?: { uri?: string; text?: string };
};

export class HiggsfieldMcpVideoStrategy {
  readonly provider = "higgsfield" as const;
  readonly type = "mcp" as const;
  private rpcId = 0;

  constructor(private readonly deps: VideoStrategyDeps = {}) {}

  async generate({
    model,
    prompt,
    quality,
    durationSeconds = DEFAULT_VIDEO_DURATION_SECONDS,
    aspectRatio = "16:9",
    referenceImages,
    referenceAssetNames,
  }: GenerateVideoInput): Promise<GenerateVideoResult> {
    const fetchImpl = this.deps.fetch ?? backendProviderFetch;
    const selectedModel = coerceVideoModel(model);
    const selectedQuality = coerceVideoQuality(quality, selectedModel);
    const selectedDuration = coerceVideoDurationSeconds(
      durationSeconds,
      selectedModel,
    );
    const { workflow, endpointId, input } = await prepareHiggsfieldSubscribeJob({
      model: selectedModel,
      prompt,
      quality: selectedQuality,
      durationSeconds: selectedDuration,
      aspectRatio,
      referenceImages,
      referenceAssetNames,
      promptBinding: "mcp",
      fetchImpl,
    });

    const client = await this.connect(fetchImpl);
    const tools = await this.listTools(client, fetchImpl);
    const toolName = pickVideoTool(tools, selectedModel, endpointId);
    logServerInfo({
      label: "[video] higgsfield mcp submit",
      metadata: {
        url: getHiggsfieldMcpUrl(),
        requestedModel: model,
        selectedModel,
        workflow,
        endpointId,
        toolName,
        imageUrls: input.image_urls,
        videoUrls: input.video_urls,
        audioUrls: input.audio_urls,
        duration: input.duration,
        resolution: input.resolution,
      },
    });
    const callResult = await this.callTool(
      client,
      fetchImpl,
      toolName,
      {
        ...input,
        model: selectedModel,
        endpoint: endpointId,
      },
    );

    const completed = await this.resolveVideoResult({
      callResult,
      fetchImpl,
      startedAt: Date.now(),
    });
    assertHiggsfieldTerminalSuccess(completed);
    const videoUrl = completed.video?.url?.trim() || extractVideoUrl(callResult);
    if (!videoUrl) {
      throw new Error("Higgsfield MCP did not return a video URL.");
    }
    const videoBytes = await downloadVideoBytes(videoUrl, {}, fetchImpl);
    if (videoBytes.length === 0) {
      throw new Error("Higgsfield returned an empty video file.");
    }

    return {
      videoBytes,
      mimeType: "video/mp4",
      jobId: completed.request_id?.trim() || `mcp-${toolName}`,
      usage: {
        costCents: providerCostCents(
          completed.usage,
          computeVideoCostCents({
            model: selectedModel,
            quality: selectedQuality,
            durationSeconds: selectedDuration,
          }),
        ),
        model: selectedModel,
        quality: selectedQuality,
        durationSeconds: selectedDuration,
      },
    };
  }

  async generateImage({
    model,
    endpoint,
    input,
  }: {
    model: string;
    endpoint: string;
    input: Record<string, unknown>;
  }): Promise<HiggsfieldRequest> {
    const fetchImpl = this.deps.fetch ?? backendProviderFetch;
    const client = await this.connect(fetchImpl);
    const tools = await this.listTools(client, fetchImpl);
    const toolName = pickImageTool(tools, model, endpoint);
    logServerInfo({
      label: "[image] higgsfield mcp submit",
      metadata: {
        url: getHiggsfieldMcpUrl(),
        requestedModel: model,
        endpoint,
        toolName,
        imageUrls: input.image_urls,
      },
    });
    const callResult = await this.callTool(client, fetchImpl, toolName, {
      ...input,
      model,
      endpoint,
    });
    const completed = await this.resolveVideoResult({
      callResult,
      fetchImpl,
      startedAt: Date.now(),
    });
    assertHiggsfieldTerminalSuccess(completed);
    return completed;
  }

  private async connect(fetchImpl: typeof fetch) {
    const url = getHiggsfieldMcpUrl();
    const headers = {
      ...(await getHiggsfieldMcpAuthHeaders()),
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    try {
      const { sessionId } = await this.rpc(
        fetchImpl,
        url,
        headers,
        "",
        "initialize",
        {
          protocolVersion: "2025-03-26",
          capabilities: { tools: {} },
          clientInfo: { name: "bextudio", version: "0.1.0" },
        },
      );
      if (!sessionId) {
        throw new DomainError(
          "higgsfield_mcp",
          "Higgsfield MCP initialize failed: no session id was returned.",
        );
      }
      await this.notify(
        fetchImpl,
        url,
        headers,
        sessionId,
        "notifications/initialized",
      );
      return { url, headers, sessionId };
    } catch (error) {
      if (isHiggsfieldMcpHandshakeError(error)) throw error;
      throw new DomainError(
        "higgsfield_mcp",
        error instanceof Error
          ? `Higgsfield MCP initialize failed: ${error.message}`
          : "Higgsfield MCP initialize failed.",
      );
    }
  }

  private async listTools(
    client: { url: string; headers: Record<string, string>; sessionId: string },
    fetchImpl: typeof fetch,
  ): Promise<McpTool[]> {
    const tools: McpTool[] = [];
    let cursor: string | undefined;
    do {
      const { result, sessionId } = await this.rpc(
        fetchImpl,
        client.url,
        client.headers,
        client.sessionId,
        "tools/list",
        cursor ? { cursor } : {},
      );
      client.sessionId = sessionId;
      const listed = asRecord(result);
      const page = Array.isArray(listed.tools) ? listed.tools : [];
      for (const tool of page) {
        const record = asRecord(tool);
        if (typeof record.name === "string" && record.name.trim()) {
          tools.push({
            name: record.name.trim(),
            description:
              typeof record.description === "string"
                ? record.description
                : undefined,
          });
        }
      }
      cursor =
        typeof listed.nextCursor === "string" && listed.nextCursor.trim()
          ? listed.nextCursor.trim()
          : undefined;
    } while (cursor);
    return tools;
  }

  private async callTool(
    client: { url: string; headers: Record<string, string>; sessionId: string },
    fetchImpl: typeof fetch,
    name: string,
    args: Record<string, unknown>,
  ): Promise<unknown> {
    const { result } = await this.rpc(
      fetchImpl,
      client.url,
      client.headers,
      client.sessionId,
      "tools/call",
      { name, arguments: args },
    );
    return result;
  }

  private async resolveVideoResult({
    callResult,
    fetchImpl,
    startedAt,
  }: {
    callResult: unknown;
    fetchImpl: typeof fetch;
    startedAt: number;
  }): Promise<HiggsfieldRequest> {
    const fromResult = requestFromUnknown(callResult);
    const status = (fromResult.status ?? "").toLowerCase();
    if (fromResult.video?.url?.trim() || status === "completed") {
      return fromResult;
    }

    const statusUrl = fromResult.request_id?.trim()
      ? higgsfieldStatusUrl(fromResult.request_id, fromResult.status_url)
      : fromResult.status_url?.trim() || "";
    if (!statusUrl) {
      const videoUrl = extractVideoUrl(callResult);
      if (videoUrl) {
        return { status: "completed", video: { url: videoUrl } };
      }
      return fromResult;
    }

    return this.pollRequest({
      statusUrl,
      fetchImpl,
      startedAt,
    });
  }

  private async pollRequest({
    statusUrl,
    fetchImpl,
    startedAt,
  }: {
    statusUrl: string;
    fetchImpl: typeof fetch;
    startedAt: number;
  }): Promise<HiggsfieldRequest> {
    const timeoutMs = this.deps.pollTimeoutMs ?? HIGGSFIELD_POLL_TIMEOUT_MS;
    const sleep = this.deps.sleep ?? defaultSleep;
    let delay = 0;
    const headers = await getHiggsfieldAuthHeaders();

    while (Date.now() - startedAt < timeoutMs) {
      if (delay > 0) await sleep(delay);
      const response = await fetchImpl(statusUrl, { method: "GET", headers });
      const raw = await response.text();
      const job = parseHiggsfieldRequest(raw);
      if (!response.ok) {
        throw new DomainError(
          "higgsfield_request",
          higgsfieldErrorMessage(job, raw, response.status),
        );
      }
      const status = (job.status ?? "").toLowerCase();
      if (
        HIGGSFIELD_TERMINAL_STATUSES.has(status) ||
        job.video?.url ||
        job.images?.some((image) => image.url?.trim())
      ) {
        return job;
      }
      delay =
        this.deps.pollIntervalMs ??
        (delay > 0 ? nextPollDelay(delay) : VIDEO_POLL_INTERVAL_MS);
    }
    throw new DomainError(
      "higgsfield_request",
      "Higgsfield is still generating this video. Wait a minute and try again, or use a shorter clip.",
    );
  }

  private async rpc(
    fetchImpl: typeof fetch,
    url: string,
    headers: Record<string, string>,
    sessionId: string,
    method: string,
    params: unknown,
  ): Promise<{ result: unknown; sessionId: string }> {
    const id = ++this.rpcId;
    const response = await fetchImpl(url, {
      method: "POST",
      headers: {
        ...headers,
        ...(sessionId ? { "mcp-session-id": sessionId } : {}),
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id,
        method,
        params,
      }),
    });
    const nextSession =
      response.headers.get("mcp-session-id")?.trim() || sessionId;
    const raw = await response.text();
    const payload = parseJsonRpcBody(
      raw,
      response.headers.get("content-type") ?? "",
    );
    if (!response.ok && !payload.result && !payload.error) {
      throw mcpRpcError(method, response.status, raw, payload);
    }
    if (payload.error) {
      throw mcpRpcError(method, response.status, raw, payload);
    }
    if (!response.ok && payload.result == null) {
      throw mcpRpcError(method, response.status, raw, payload);
    }
    return { result: payload.result, sessionId: nextSession };
  }

  private async notify(
    fetchImpl: typeof fetch,
    url: string,
    headers: Record<string, string>,
    sessionId: string,
    method: string,
  ) {
    await fetchImpl(url, {
      method: "POST",
      headers: {
        ...headers,
        ...(sessionId ? { "mcp-session-id": sessionId } : {}),
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method,
      }),
    });
  }
}

export function isHiggsfieldMcpHandshakeError(error: unknown): error is Error {
  return isDomainErrorWithCode(error, "higgsfield_mcp")
    || (error instanceof Error && /Higgsfield MCP initialize failed/i.test(error.message));
}

function mcpRpcError(
  method: string,
  status: number,
  raw: string,
  payload: JsonRpcResponse,
): DomainError {
  const rpcMessage =
    typeof payload.error?.message === "string" && payload.error.message.trim()
      ? payload.error.message.trim()
      : payload.error
        ? JSON.stringify(payload.error)
        : raw.replace(/\s+/g, " ").trim().slice(0, 240);
  const code = method === "initialize" ? "higgsfield_mcp" : "higgsfield_request";
  const message = rpcMessage
    ? `Higgsfield MCP ${method} failed with status ${status}: ${rpcMessage}`
    : `Higgsfield MCP ${method} failed with status ${status}.`;
  const withAuthHint =
    status === 401 ? `${message} ${HIGGSFIELD_MCP_AUTH_MESSAGE}` : message;
  if (method === "initialize") {
    logServerError({
      label: "[video] higgsfield mcp initialize failed",
      error: new Error(withAuthHint),
      metadata: { status, method },
    });
  }
  return new DomainError(code, withAuthHint);
}

export function pickImageTool(
  tools: McpTool[],
  model: string,
  endpointId: string,
): string {
  if (tools.length === 0) {
    throw new Error("Higgsfield MCP did not expose any tools.");
  }
  const modelNeedle = model.toLowerCase();
  const endpointNeedle = endpointId.toLowerCase();
  const scored = tools.map((tool) => {
    const haystack = `${tool.name} ${tool.description ?? ""}`.toLowerCase();
    let score = 0;
    if (haystack.includes(endpointNeedle)) score += 100;
    if (haystack.includes(modelNeedle)) score += 60;
    if (haystack.includes("generate_image") || haystack.includes("generate-image")) {
      score += 30;
    }
    if (haystack.includes("gpt-image") || haystack.includes("flare") || haystack.includes("soul")) {
      score += 15;
    }
    if (haystack.includes("image")) score += 20;
    if (haystack.includes("video")) score -= 30;
    return { name: tool.name, score };
  });
  scored.sort((left, right) => right.score - left.score);
  if ((scored[0]?.score ?? 0) <= 0) {
    throw new Error("Higgsfield MCP did not expose an image generation tool.");
  }
  return scored[0]!.name;
}

export function pickVideoTool(
  tools: McpTool[],
  model: string,
  endpointId: string,
): string {
  if (tools.length === 0) {
    throw new Error("Higgsfield MCP did not expose any tools.");
  }
  const modelNeedle = model.toLowerCase();
  const endpointNeedle = endpointId.toLowerCase();
  const scored = tools.map((tool) => {
    const haystack = `${tool.name} ${tool.description ?? ""}`.toLowerCase();
    let score = 0;
    if (haystack.includes(endpointNeedle)) score += 100;
    if (haystack.includes(modelNeedle)) score += 60;
    if (haystack.includes("reference-to-video") || haystack.includes("reference_to_video")) {
      score += 40;
    }
    if (haystack.includes("text-to-video") || haystack.includes("text_to_video")) {
      score += 40;
    }
    if (haystack.includes("seedance")) score += 25;
    if (haystack.includes("generate_video") || haystack.includes("generate-video")) {
      score += 20;
    }
    if (haystack.includes("video")) score += 8;
    return { name: tool.name, score };
  });
  scored.sort((a, b) => b.score - a.score);
  if (scored[0].score <= 0) {
    throw new Error("Higgsfield MCP did not expose a video generation tool.");
  }
  return scored[0].name;
}

function parseJsonRpcBody(raw: string, contentType: string): JsonRpcResponse {
  const trimmed = raw.trim();
  if (!trimmed) return {};
  const jsonText =
    contentType.includes("text/event-stream") ||
    trimmed.startsWith("event:") ||
    trimmed.startsWith("data:")
      ? lastSseData(trimmed)
      : trimmed;
  if (!jsonText) return {};
  try {
    const parsed = JSON.parse(jsonText) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as JsonRpcResponse)
      : {};
  } catch {
    return {};
  }
}

function lastSseData(raw: string): string {
  const chunks = raw
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim())
    .filter((line) => line && line !== "[DONE]");
  return chunks.at(-1) ?? "";
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

function requestFromUnknown(value: unknown): HiggsfieldRequest {
  const direct = parseIfRequest(value);
  if (direct.request_id || direct.status_url || direct.video?.url) {
    return direct;
  }
  const record = asRecord(value);
  const structured = parseIfRequest(record.structuredContent);
  if (structured.request_id || structured.status_url || structured.video?.url) {
    return structured;
  }
  const content = Array.isArray(record.content) ? record.content : [];
  for (const item of content) {
    const entry = item as McpContentItem;
    if (typeof entry.text === "string") {
      const parsed = parseHiggsfieldRequest(entry.text);
      if (parsed.request_id || parsed.status_url || parsed.video?.url) {
        return parsed;
      }
    }
  }
  return direct;
}

function parseIfRequest(value: unknown): HiggsfieldRequest {
  if (!value || typeof value !== "object") return {};
  return value as HiggsfieldRequest;
}

function extractVideoUrl(value: unknown): string {
  const record = asRecord(value);
  const nested = [
    record.url,
    asRecord(record.video).url,
    asRecord(record.structuredContent).url,
    asRecord(asRecord(record.structuredContent).video).url,
  ];
  for (const candidate of nested) {
    if (typeof candidate === "string" && isMediaUrl(candidate)) {
      return candidate;
    }
  }
  const content = Array.isArray(record.content) ? record.content : [];
  for (const item of content) {
    const entry = item as McpContentItem;
    const uri = entry.uri || entry.resource?.uri;
    if (typeof uri === "string" && isMediaUrl(uri)) return uri;
    const text = entry.text || entry.resource?.text;
    if (typeof text === "string") {
      const parsed = parseHiggsfieldRequest(text);
      if (parsed.video?.url && isMediaUrl(parsed.video.url)) {
        return parsed.video.url;
      }
      const match = text.match(/https?:\/\/[^\s"'<>]+\.mp4(?:\?[^\s"'<>]*)?/i);
      if (match?.[0]) return match[0];
    }
  }
  return "";
}

function isMediaUrl(value: string): boolean {
  return /^https?:\/\//i.test(value.trim());
}
