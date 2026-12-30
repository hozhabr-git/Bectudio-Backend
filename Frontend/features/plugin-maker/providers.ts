import "server-only";

import OpenAI from "openai";
import { backendProviderFetch } from "@/lib/backend/provider-fetch";

import {
  assertProviderChoice,
  resolveProviderModel,
  snapshotProviderEnv,
  textProviderSpec,
  TEXT_PROVIDERS,
  type ProviderEnv,
  type TextProviderId,
} from "@/features/plugin-maker/schema";
import { readTrimmedRuntimeEnv } from "@/lib/env/runtime";
import { DomainError } from "@/lib/errors";
import { getOpenRouterRequestHeaders } from "@/lib/openrouter/client";
import { resolveProviderApiKey } from "@/features/provider-settings/runtime";

const REQUEST_TIMEOUT_MS = 180_000;

export async function currentProviderEnv(providerId: string = "openrouter") {
  const provider = textProviderSpec(providerId);
  if (!provider) throw new DomainError("plugin_maker_provider", "Choose a supported provider.");
  await resolveProviderApiKey(providerId.toUpperCase());
  const env = snapshotProviderEnv((name) => readTrimmedRuntimeEnv(name));
  for (const spec of TEXT_PROVIDERS) for (const key of spec.envKeys) delete env[key];
  // Availability marker only; credentials are resolved again at execution.
  env[provider.envKeys[0]] = "brand-authorized";
  return env;
}

export async function completePluginMakerText(input: {
  providerId: TextProviderId;
  model: string;
  system: string;
  user?: string;
  messages?: Array<{ role: "user" | "assistant"; content: string }>;
  env?: ProviderEnv;
}) {
  const env = input.env ?? await currentProviderEnv(input.providerId);
  assertProviderChoice(input.providerId, env);
  const provider = textProviderSpec(input.providerId);
  if (!provider) {
    throw new DomainError(
      "plugin_maker_provider",
      "Choose a provider that has an API key configured.",
    );
  }
  const apiKey = await resolveProviderApiKey(input.providerId.toUpperCase());
  const model = resolveProviderModel(input.providerId, env, input.model);

  if (input.providerId === "anthropic") {
    return completeAnthropic({
      apiKey,
      model,
      system: input.system,
      user: input.user ?? "",
    });
  }

  return completeOpenAICompatible({
    providerId: input.providerId,
    apiKey,
    model,
    system: input.system,
    user: input.user ?? "",
    messages: input.messages,
  });
}

function providerBaseUrl(providerId: TextProviderId) {
  switch (providerId) {
    case "openrouter":
      return "https://openrouter.ai/api/v1";
    case "openai":
      return "https://api.openai.com/v1";
    case "google":
      return "https://generativelanguage.googleapis.com/v1beta/openai/";
    case "groq":
      return "https://api.groq.com/openai/v1";
    case "together":
      return "https://api.together.xyz/v1";
    case "anthropic":
      return "https://api.anthropic.com/v1";
  }
}

async function completeOpenAICompatible(input: {
  providerId: TextProviderId;
  apiKey: string;
  model: string;
  system: string;
  user: string;
  messages?: Array<{ role: "user" | "assistant"; content: string }>;
}) {
  const client = new OpenAI({
    apiKey: input.apiKey,
    fetch: backendProviderFetch,
    baseURL: providerBaseUrl(input.providerId),
    timeout: REQUEST_TIMEOUT_MS,
    maxRetries: 1,
    defaultHeaders:
      input.providerId === "openrouter"
        ? getOpenRouterRequestHeaders()
        : undefined,
  });
  const usesCompletionTokens =
    input.providerId === "openai" && input.model.startsWith("gpt-5");
  const completion = await client.chat.completions.create({
    model: input.model,
    messages: [
      { role: "system", content: input.system },
      ...(input.messages && input.messages.length > 0
        ? input.messages
        : [{ role: "user" as const, content: input.user }]),
    ],
    ...(usesCompletionTokens
      ? { max_completion_tokens: 32_000 }
      : { max_tokens: 32_000, temperature: 0.4 }),
  });
  const text = completion.choices[0]?.message?.content?.trim() ?? "";
  if (!text) {
    throw new DomainError(
      "plugin_maker_provider",
      "The provider returned an empty package.",
    );
  }
  return text;
}

async function completeAnthropic(input: {
  apiKey: string;
  model: string;
  system: string;
  user: string;
}) {
  const response = await backendProviderFetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": input.apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: input.model,
      max_tokens: 32_000,
      system: input.system,
      messages: [{ role: "user", content: input.user }],
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 280);
    throw new DomainError(
      "plugin_maker_provider",
      `Anthropic returned ${response.status}. ${detail}`,
    );
  }
  const payload = (await response.json()) as {
    content?: Array<{ type?: string; text?: string }>;
  };
  const text = (payload.content ?? [])
    .filter((block) => block.type === "text" && block.text)
    .map((block) => block.text)
    .join("\n")
    .trim();
  if (!text) {
    throw new DomainError(
      "plugin_maker_provider",
      "The provider returned an empty package.",
    );
  }
  return text;
}
