import { afterEach, describe, expect, it } from "vitest";

import { readLlmModel, readLlmProvider } from "@/lib/llm/config";
import { DEFAULT_TEXT_MODEL } from "@/lib/openrouter/models";
import { getOpenRouterModel } from "@/lib/openrouter/client";

describe("LLM env config", () => {
  const snapshot = {
    LLM_PROVIDER: process.env.LLM_PROVIDER,
    TEXT_PROVIDER: process.env.TEXT_PROVIDER,
    OPENROUTER_MODEL: process.env.OPENROUTER_MODEL,
    LLM_MODEL: process.env.LLM_MODEL,
  };

  afterEach(() => {
    restoreEnv("LLM_PROVIDER", snapshot.LLM_PROVIDER);
    restoreEnv("TEXT_PROVIDER", snapshot.TEXT_PROVIDER);
    restoreEnv("OPENROUTER_MODEL", snapshot.OPENROUTER_MODEL);
    restoreEnv("LLM_MODEL", snapshot.LLM_MODEL);
  });

  it("defaults missing configuration to OpenRouter Claude Sonnet", () => {
    delete process.env.LLM_PROVIDER;
    delete process.env.TEXT_PROVIDER;
    delete process.env.OPENROUTER_MODEL;
    delete process.env.LLM_MODEL;

    expect(readLlmProvider()).toBe("openrouter");
    expect(readLlmModel()).toBe(DEFAULT_TEXT_MODEL);
  });

  it("rejects explicit unsupported settings instead of silently replacing them", () => {
    process.env.LLM_PROVIDER = "unsupported";
    process.env.OPENROUTER_MODEL = "unsupported/model";
    expect(() => readLlmProvider()).toThrow(/LLM_PROVIDER/);
    expect(() => readLlmModel()).toThrow(/OPENROUTER_MODEL/);
  });

  it("reads the LLM type from env config", () => {
    process.env.LLM_PROVIDER = "openrouter";
    process.env.OPENROUTER_MODEL = "anthropic/claude-sonnet-4.5";
    expect(readLlmProvider()).toBe("openrouter");
    expect(readLlmModel()).toBe("anthropic/claude-sonnet-4.5");
    expect(DEFAULT_TEXT_MODEL).toBe("anthropic/claude-sonnet-5.5");

    process.env.OPENROUTER_MODEL = "anthropic/claude-sonnet-5.5";
    expect(readLlmModel()).toBe("anthropic/claude-sonnet-5.5");

    process.env.OPENROUTER_MODEL = "openai/gpt-5.6-sol";
    expect(readLlmModel()).toBe("openai/gpt-5.6-sol");
    expect(getOpenRouterModel()).toBe("openai/gpt-5.6-sol");
  });
});

function restoreEnv(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}
