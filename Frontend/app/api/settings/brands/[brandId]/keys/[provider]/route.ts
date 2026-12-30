import { authorizeProviderSettings, privateJson, readSettingsBody } from "@/features/provider-settings/auth";
import { isProviderId, validProviderKey } from "@/features/provider-settings/catalog";
import { listProviderSettings, removeBrandProviderKey, saveBrandProviderKey } from "@/features/provider-settings/store";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ brandId: string; provider: string }> };
export async function PUT(request: Request, context: Context) {
  const { brandId, provider } = await context.params;
  if (!isProviderId(provider)) return privateJson({ message: "Invalid provider" }, 400);
  const auth = await authorizeProviderSettings(request, brandId);
  if (auth.error) return auth.error;
  let body: unknown;
  try { body = await readSettingsBody(request); } catch { return privateJson({ message: "Invalid request" }, 400); }
  if (!body || typeof body !== "object" || !("apiKey" in body) || !validProviderKey(provider, body.apiKey)) return privateJson({ message: "Invalid API key" }, 400);
  try {
    if (!(await listProviderSettings()).some(p => p.id === provider && p.enabled)) return privateJson({ message: "Provider is disabled" }, 403);
    await saveBrandProviderKey(brandId, provider, body.apiKey.trim(), auth.user.id);
    return privateJson({ saved: true });
  } catch { return privateJson({ message: "Could not save API key" }, 500); }
}
export async function DELETE(request: Request, context: Context) {
  const { brandId, provider } = await context.params;
  if (!isProviderId(provider)) return privateJson({ message: "Invalid provider" }, 400);
  const auth = await authorizeProviderSettings(request, brandId);
  if (auth.error) return auth.error;
  try {
    await removeBrandProviderKey(brandId, provider, auth.user.id);
    return privateJson({ removed: true });
  } catch { return privateJson({ message: "Could not remove API key" }, 500); }
}
