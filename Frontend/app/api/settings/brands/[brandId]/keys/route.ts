import { authorizeProviderSettings, privateJson } from "@/features/provider-settings/auth";
import { listBrandProviderSettings } from "@/features/provider-settings/store";
export const dynamic = "force-dynamic";
export async function GET(request: Request, context: { params: Promise<{ brandId: string }> }) {
  const { brandId } = await context.params;
  const auth = await authorizeProviderSettings(request, brandId);
  if (auth.error) return auth.error;
  try {
    const providers = await listBrandProviderSettings(brandId);
    return privateJson({ providers: auth.admin ? providers : providers.filter(p => p.enabled || p.configured) });
  } catch { return privateJson({ message: "Could not load key settings" }, 500); }
}
