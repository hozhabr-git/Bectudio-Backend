import { createBrowserClient } from "@supabase/ssr";

import { authCookieDomain } from "@/features/tenant/host";
import { getPublicSupabaseEnv } from "@/lib/supabase/env";

export function createClient() {
  const { supabaseUrl, supabaseAnonKey } = getPublicSupabaseEnv();
  const domain =
    typeof window === "undefined"
      ? undefined
      : authCookieDomain(window.location.host);

  return createBrowserClient(
    supabaseUrl,
    supabaseAnonKey,
    domain ? { cookieOptions: { domain } } : undefined,
  );
}
