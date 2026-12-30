export const providers = [
  { id: "OPENROUTER", name: "OpenRouter" },
  { id: "HIGGSFIELD", name: "Higgsfield" },
  { id: "COMETAPI", name: "CometAPI" },
  { id: "OPENAI", name: "OpenAI" },
  { id: "ANTHROPIC", name: "Claude / Anthropic" },
] as const;
export type ProviderId = (typeof providers)[number]["id"];
export type ProviderSetting = { id: ProviderId; name: string; enabled: boolean };
export type BrandProviderSetting = ProviderSetting & { configured: boolean; updatedAt: string | null };
export function isProviderId(value: string): value is ProviderId {
  return providers.some(provider => provider.id === value);
}
export function validProviderKey(provider: ProviderId, value: unknown): value is string {
  if (typeof value !== "string") return false;
  const key = value.trim();
  if (key.length < 8 || key.length > 4096 || /\s/.test(key)) return false;
  // Higgsfield authenticates with the API key ID and secret together.
  return provider !== "HIGGSFIELD" || /^[^:]+:[^:]+$/.test(key);
}
