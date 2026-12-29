import "server-only";

import { requireRuntimeChoice, readTrimmedRuntimeEnv } from "@/lib/env/runtime";
import { DomainError } from "@/lib/errors";
import { DEFAULT_TEXT_MODEL, isTextModelId, type TextModelId } from "@/lib/openrouter/models";

export type LlmProvider = "openrouter";

export function readLlmProvider(): LlmProvider {
  if (!readTrimmedRuntimeEnv("LLM_PROVIDER") && !readTrimmedRuntimeEnv("TEXT_PROVIDER")) {
    return "openrouter";
  }
  return requireRuntimeChoice(
    ["LLM_PROVIDER", "TEXT_PROVIDER"],
    ["openrouter"],
    "LLM_PROVIDER",
  );
}

export function readLlmModel(): TextModelId {
  const raw =
    readTrimmedRuntimeEnv("OPENROUTER_MODEL") || readTrimmedRuntimeEnv("LLM_MODEL");
  if (!raw) return DEFAULT_TEXT_MODEL;
  if (isTextModelId(raw)) return raw;
  throw new DomainError(
    "llm_config",
    "Set OPENROUTER_MODEL to an OpenRouter Claude Opus, Claude Sonnet, or GPT 5 model.",
  );
}
