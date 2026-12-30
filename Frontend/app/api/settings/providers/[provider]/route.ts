import { authorizeProviderSettings, privateJson, readSettingsBody } from "@/features/provider-settings/auth";
import { isProviderId } from "@/features/provider-settings/catalog";
import { setProviderEnabled } from "@/features/provider-settings/store";
export const dynamic = "force-dynamic";
export async function PATCH(request: Request, context: { params: Promise<{ provider: string }> }) {
  const { provider } = await context.params;
  if (!isProviderId(provider)) return privateJson({ message: "Invalid provider" }, 400);
  const auth = await authorizeProviderSettings(request);
  if (auth.error) return auth.error;
  let body: unknown;
  try { body = await readSettingsBody(request); } catch { return privateJson({ message: "Invalid request" }, 400); }
  if (!body || typeof body !== "object" || !("enabled" in body) || typeof body.enabled !== "boolean") return privateJson({ message: "Invalid request" }, 400);
  try {
    await setProviderEnabled(provider, body.enabled, auth.user.id);
    return privateJson({ saved: true });
  } catch { return privateJson({ message: "Could not save provider settings" }, 500); }
}
