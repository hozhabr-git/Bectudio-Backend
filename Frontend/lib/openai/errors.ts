import "server-only";

function stringFromUnknown(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function getOpenAIErrorParts(error: unknown) {
  if (!error || typeof error !== "object") {
    return { message: stringFromUnknown(error), status: null, code: "", type: "" };
  }

  const record = error as {
    message?: unknown;
    status?: unknown;
    code?: unknown;
    type?: unknown;
  };

  return {
    message: stringFromUnknown(record.message),
    status: typeof record.status === "number" ? record.status : null,
    code: stringFromUnknown(record.code),
    type: stringFromUnknown(record.type),
  };
}

export function toOpenAIUserErrorMessage(error: unknown): string | null {
  const { message, status, code, type } = getOpenAIErrorParts(error);
  const haystack = `${status ?? ""} ${code} ${type} ${message}`.toLowerCase();

  if (
    haystack.includes("key_encryption_key") ||
    haystack.includes("key_encryption_keys") ||
    haystack.includes("encryption key") ||
    haystack.includes("invalid encrypted secret") ||
    haystack.includes("unsupported state") ||
    haystack.includes("unable to authenticate data")
  ) {
    return "Server cannot decrypt the stored OpenAI API key. Set the same KEY_ENCRYPTION_KEY in production, then redeploy, or re-save the OpenAI key in AI Studio after fixing production env.";
  }

  if (
    code === "insufficient_quota" ||
    haystack.includes("exceeded your current quota") ||
    haystack.includes("check your plan and billing")
  ) {
    return "OpenAI quota or billing limit has been reached. Ask a Platform Owner to check OpenAI billing or replace the key in AI Studio.";
  }

  if (
    status === 401 ||
    haystack.includes("invalid api key") ||
    haystack.includes("incorrect api key")
  ) {
    return "OpenAI API key is invalid. Ask a Platform Owner to update the key in AI Studio.";
  }

  if (
    status === 404 &&
    haystack.includes("vector store") &&
    haystack.includes("not found")
  ) {
    return "OpenAI vector store is no longer available for the current API key. Ask a Platform Owner to rebuild Brand Brain.";
  }

  if (status === 429 || haystack.includes("rate limit")) {
    return "OpenAI is rate limiting requests. Try again shortly.";
  }

  if (status !== null && status >= 500) {
    return "OpenAI is temporarily unavailable. Try again shortly.";
  }

  return null;
}

export function isUpstreamConnectionError(error: unknown): boolean {
  const { message, code, type } = getOpenAIErrorParts(error);
  const name = error instanceof Error ? error.name : "";
  const haystack = `${name} ${code} ${type} ${message}`.toLowerCase();
  return (
    name === "APIConnectionError" ||
    name === "APIConnectionTimeoutError" ||
    name === "TimeoutError" ||
    haystack.includes("connection error") ||
    haystack.includes("api connection") ||
    haystack.includes("fetch failed") ||
    haystack.includes("network") ||
    haystack.includes("econnrefused") ||
    haystack.includes("enotfound") ||
    haystack.includes("etimedout") ||
    haystack.includes("econnreset") ||
    haystack.includes("socket") ||
    haystack.includes("timed out") ||
    haystack.includes("timeout")
  );
}

const OPENROUTER_CREDIT_MESSAGE =
  "OpenRouter has no remaining credits for this request (including in-flight ones). Wait a moment and try again, or ask a Platform Owner to add OpenRouter credits.";

const OPENROUTER_TOKEN_LIMIT_MESSAGE =
  "This request is larger than the current OpenRouter credit window. Wait a moment and try again, or ask a Platform Owner to add OpenRouter credits.";

export function isOpenRouterCreditError(error: unknown): boolean {
  const { message, status, code } = getOpenAIErrorParts(error);
  const haystack = `${status ?? ""} ${code} ${message}`.toLowerCase();
  return (
    status === 402 ||
    haystack.includes("payment required") ||
    haystack.includes("available credits") ||
    haystack.includes("in-flight requests") ||
    haystack.includes("insufficient credits") ||
    haystack.includes("tokens limit exceeded") ||
    haystack.includes("prompt tokens limit") ||
    (/\b402\b/.test(haystack) && haystack.includes("credit"))
  );
}

export function toOpenRouterUserErrorMessage(error: unknown): string | null {
  if (!isOpenRouterCreditError(error)) return null;
  const haystack = (
    error instanceof Error ? error.message : String(error)
  ).toLowerCase();
  if (
    haystack.includes("tokens limit exceeded") ||
    haystack.includes("prompt tokens limit")
  ) {
    return OPENROUTER_TOKEN_LIMIT_MESSAGE;
  }
  return OPENROUTER_CREDIT_MESSAGE;
}

export function isSkippableOpenRouterError(error: unknown): boolean {
  return isUpstreamConnectionError(error);
}
