import { authorizeProviderSettings, privateJson, readSettingsBody } from "@/features/provider-settings/auth";
import { setBrandGuestSetting } from "@/features/provider-settings/store";

export async function PATCH(request: Request, context: { params: Promise<{ brandId: string }> }) {
  const { brandId } = await context.params;
  const auth = await authorizeProviderSettings(request, brandId);
  if (auth.error) return auth.error;
  if (!auth.admin) return privateJson({ message: "Administrator access required" }, 403);
  let isGuest: unknown;
  try { isGuest = (await readSettingsBody(request) as { isGuest?: unknown } | null)?.isGuest; }
  catch { return privateJson({ message: "Invalid request" }, 400); }
  if (typeof isGuest !== "boolean") return privateJson({ message: "Invalid guest setting" }, 400);
  try {
    await setBrandGuestSetting(brandId, isGuest, auth.user.id);
    return privateJson({ saved: true, isGuest });
  } catch { return privateJson({ message: "Could not save guest setting" }, 500); }
}
