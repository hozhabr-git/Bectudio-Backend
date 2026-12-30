import { backendProviderFetch } from "@/lib/backend/provider-fetch";
import "server-only";

import { resolveProviderApiKey } from "@/features/provider-settings/runtime";
import { getOpenRouterRequestHeaders } from "@/lib/openrouter/client";

export async function searchTheWeb(query: string, model: string) {
  const apiKey = await resolveProviderApiKey("OPENROUTER");
  const question = query.trim().slice(0, 1_000);
  if (!apiKey || !question) return "";
  try {
    const response = await backendProviderFetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        ...getOpenRouterRequestHeaders(),
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "user",
            content: `Search the public web and answer with the useful facts and the source names:\n${question}`,
          },
        ],
        plugins: [{ id: "web", max_results: 5 }],
      }),
      signal: AbortSignal.timeout(45_000),
    });
    if (!response.ok) return "";
    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return payload.choices?.[0]?.message?.content?.trim().slice(0, 6_000) ?? "";
  } catch {
    return "";
  }
}
