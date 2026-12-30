import "server-only";

import { DomainError } from "@/lib/errors";
import { logServerError, logServerInfo } from "@/lib/logging/server";
import { isUpstreamConnectionError } from "@/lib/openai/errors";
import {
  getHiggsfieldCredentials,
  higgsfieldErrorMessage,
  HIGGSFIELD_API_BASE_URL,
  HIGGSFIELD_INPUT_REJECTED_MESSAGE,
  parseHiggsfieldRequest,
  semanticHiggsfieldInputError,
  type HiggsfieldRequest,
} from "@/lib/video/higgsfield";
import {
  HIGGSFIELD_POLL_TIMEOUT_MS,
  VIDEO_POLL_INTERVAL_MS,
} from "@/lib/video/poll";

export type HiggsfieldSubscribe = (
  endpoint: string,
  options: {
    input: Record<string, unknown>;
    withPolling?: boolean;
  },
) => Promise<unknown>;

export async function subscribeHiggsfield(
  endpoint: string,
  options: {
    input: Record<string, unknown>;
    withPolling?: boolean;
    pollIntervalMs?: number;
    pollTimeoutMs?: number;
  },
): Promise<HiggsfieldRequest> {
  const { createHiggsfieldClient } = await import("@higgsfield/client/v2");
  const credentials = await getHiggsfieldCredentials();
  const client = createHiggsfieldClient({
    credentials,
    baseURL: HIGGSFIELD_API_BASE_URL,
    pollInterval: Math.max(options.pollIntervalMs ?? VIDEO_POLL_INTERVAL_MS, 1),
    maxPollTime: options.pollTimeoutMs ?? HIGGSFIELD_POLL_TIMEOUT_MS,
  });

  logServerInfo({
    label: "[video] higgsfield subscribe",
    metadata: {
      endpoint,
      withPolling: options.withPolling !== false,
      imageUrls: options.input.image_urls,
      videoUrls: options.input.video_urls,
      audioUrls: options.input.audio_urls,
    },
  });

  try {
    const result = await client.subscribe(endpoint, {
      input: options.input,
      withPolling: options.withPolling !== false,
    });
    return parseHiggsfieldRequest(JSON.stringify(result));
  } catch (error) {
    logServerError({
      label: "[video] higgsfield subscribe failed",
      error,
      metadata: {
        endpoint,
        errorName: error instanceof Error ? error.name : undefined,
        statusCode:
          error && typeof error === "object" && "statusCode" in error
            ? (error as { statusCode?: number }).statusCode
            : undefined,
        details:
          error && typeof error === "object" && "details" in error
            ? (error as { details?: unknown }).details
            : undefined,
      },
    });
    throw mapHiggsfieldSdkError(error);
  }
}

function mapHiggsfieldSdkError(error: unknown): DomainError {
  if (error instanceof DomainError) return error;
  const name = error instanceof Error ? error.name : "";
  const message = error instanceof Error ? error.message : String(error);
  const statusCode =
    error && typeof error === "object" && "statusCode" in error
      ? Number((error as { statusCode?: number }).statusCode)
      : 0;
  const responseData =
    error && typeof error === "object" && "responseData" in error
      ? (error as { responseData?: unknown }).responseData
      : undefined;

  if (isHiggsfieldConnectionError(error)) {
    return new DomainError(
      "higgsfield_request",
      "Could not reach Higgsfield. Try again in a moment.",
    );
  }
  if (name === "BadInputError" || name === "ValidationError") {
    return new DomainError(
      "higgsfield_request",
      message
        ? semanticHiggsfieldInputError(message)
        : HIGGSFIELD_INPUT_REJECTED_MESSAGE,
    );
  }
  if (name === "TimeoutError") {
    return new DomainError(
      "higgsfield_request",
      "Higgsfield is still generating this video. Wait a minute and try again, or use a shorter clip.",
    );
  }
  if (name === "AuthenticationError" || name === "CredentialsMissedError") {
    return new DomainError(
      "higgsfield_config",
      "Higgsfield credentials are invalid. Set HF_CREDENTIALS to KEY_ID:KEY_SECRET.",
    );
  }
  if (name === "NotEnoughCreditsError") {
    return new DomainError(
      "higgsfield_request",
      "Higgsfield does not have enough credits for this video.",
    );
  }

  const payload =
    responseData && typeof responseData === "object"
      ? (responseData as HiggsfieldRequest)
      : {};
  const detail = higgsfieldErrorMessage(
    payload,
    typeof responseData === "string" ? responseData : message,
    statusCode || 500,
  );
  return new DomainError(
    "higgsfield_request",
    semanticHiggsfieldInputError(detail || message),
  );
}

export function isHiggsfieldConnectionError(error: unknown) {
  if (isUpstreamConnectionError(error)) return true;
  const message = error instanceof Error ? error.message : String(error);
  const cause =
    error instanceof Error && error.cause instanceof Error
      ? error.cause.message
      : "";
  const haystack = `${message} ${cause}`.toLowerCase();
  return (
    haystack.includes("econnrefused") ||
    haystack.includes("enotfound") ||
    haystack.includes("etimedout") ||
    haystack.includes("econnreset") ||
    haystack.includes("eai_again") ||
    haystack.includes("network") ||
    haystack.includes("fetch failed")
  );
}
