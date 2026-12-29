import { describe, expect, it } from "vitest";

import {
  toOpenAIUserErrorMessage,
  toOpenRouterUserErrorMessage,
  isOpenRouterCreditError,
  isSkippableOpenRouterError,
  isUpstreamConnectionError,
} from "@/lib/openai/errors";

describe("OpenAI user-facing error mapping", () => {
  it("maps quota failures to an actionable safe message", () => {
    const message = toOpenAIUserErrorMessage({
      status: 429,
      code: "insufficient_quota",
      message:
        "You exceeded your current quota, please check your plan and billing details. For more information, read the docs: https://platform.openai.com/docs/guides/error-codes/api-errors.",
    });

    expect(message).toBe(
      "OpenAI quota or billing limit has been reached. Ask a Platform Owner to check OpenAI billing or replace the key in AI Studio.",
    );
    expect(message).not.toContain("https://");
  });

  it("maps invalid key failures without exposing the upstream text", () => {
    expect(
      toOpenAIUserErrorMessage({
        status: 401,
        message: "Incorrect API key provided: sk-test",
      }),
    ).toBe(
      "OpenAI API key is invalid. Ask a Platform Owner to update the key in AI Studio.",
    );
  });

  it("maps missing vector stores after key/project changes", () => {
    expect(
      toOpenAIUserErrorMessage({
        status: 404,
        message:
          "Vector store vs_old not found in organization org_old, project proj_new.",
      }),
    ).toBe(
      "OpenAI vector store is no longer available for the current API key. Ask a Platform Owner to rebuild Brand Brain.",
    );
  });

  it("detects OpenAI SDK connection failures", () => {
    const error = new Error("Connection error.");
    error.name = "APIConnectionError";
    expect(isUpstreamConnectionError(error)).toBe(true);
    expect(isUpstreamConnectionError(new Error("Incorrect API key"))).toBe(
      false,
    );
    expect(isUpstreamConnectionError(new Error("Request timed out."))).toBe(
      true,
    );
  });
});

describe("OpenRouter credit error mapping", () => {
  const inFlightError = new Error(
    "402 This request would exceed your available credits given your current in-flight requests. Retry after in-flight requests settle, or add credits.",
  );

  it("detects OpenRouter 402 in-flight credit failures", () => {
    expect(isOpenRouterCreditError(inFlightError)).toBe(true);
    expect(isOpenRouterCreditError({ status: 402, message: "Payment Required" })).toBe(
      true,
    );
    expect(isOpenRouterCreditError(new Error("Incorrect API key"))).toBe(false);
    expect(isUpstreamConnectionError(inFlightError)).toBe(false);
  });

  it("maps OpenRouter 402 to an actionable message without upstream text", () => {
    const message = toOpenRouterUserErrorMessage(inFlightError);
    expect(message).toBe(
      "OpenRouter has no remaining credits for this request (including in-flight ones). Wait a moment and try again, or ask a Platform Owner to add OpenRouter credits.",
    );
    expect(message).not.toContain("402");
    expect(toOpenRouterUserErrorMessage(new Error("Incorrect API key"))).toBeNull();
  });

  it("maps OpenRouter prompt-token 402 without generating from the raw chat", () => {
    const error = new Error(
      "402 Prompt tokens limit exceeded: 20615 > 18553. To increase, visit https://openrouter.ai/settings/credits and add more credits",
    );
    expect(isOpenRouterCreditError(error)).toBe(true);
    expect(toOpenRouterUserErrorMessage(error)).toBe(
      "This request is larger than the current OpenRouter credit window. Wait a moment and try again, or ask a Platform Owner to add OpenRouter credits.",
    );
    expect(isSkippableOpenRouterError(error)).toBe(false);
  });

  it("does not skip prompt rewrite on credit failures", () => {
    expect(isSkippableOpenRouterError(inFlightError)).toBe(false);
    expect(isSkippableOpenRouterError(new Error("Connection error."))).toBe(true);
    expect(isSkippableOpenRouterError(new Error("Incorrect API key"))).toBe(false);
  });

  it.each([
    [401, "authenticate"],
    [402, "credits"],
    [403, "permissions"],
    [404, "model is unavailable"],
    [429, "rate limiting"],
    [503, "temporarily unavailable"],
  ])("maps HTTP and streamed %i errors without leaking upstream details", (status, expected) => {
    for (const error of [{ status, message: "private upstream details" }, { code: status, message: "private upstream details" }]) {
      const message = toOpenRouterUserErrorMessage(error, { confirmedProvider: true });
      expect(message).toContain(expected);
      expect(message).not.toContain("private upstream details");
      expect(message).not.toContain("OpenAI");
    }
  });

  it("explains timeouts and prematurely ended streams", () => {
    expect(toOpenRouterUserErrorMessage(new Error("Request timed out."), { confirmedProvider: true })).toContain("connection to OpenRouter");
    expect(toOpenRouterUserErrorMessage({ code: "incomplete_stream" }, { confirmedProvider: true })).toContain("connection to OpenRouter");
  });
});
