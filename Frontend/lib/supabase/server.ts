import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";

import { authCookieDomain } from "@/features/tenant/host";
import { getPublicSupabaseEnv } from "@/lib/supabase/env";

async function requestHost() {
  try {
    const headerList = await headers();
    return headerList.get("x-forwarded-host") ?? headerList.get("host");
  } catch {
    return null;
  }
}

export async function createClient() {
  const cookieStore = await cookies();
  const { supabaseUrl, supabaseAnonKey } = getPublicSupabaseEnv();
  const host = await requestHost();

  const domain = authCookieDomain(host);

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    ...(domain ? { cookieOptions: { domain } } : {}),
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server Components cannot write cookies. Server Actions and Route
          // Handlers can still persist refreshed Supabase session cookies.
        }
      },
    },
  });
}
