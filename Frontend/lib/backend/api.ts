import "server-only";

import { cookies, headers as requestHeaders } from "next/headers";
import { cache } from "react";
import { forwardClientIp } from "@/lib/backend/client-ip";

import { serverConfig } from "@/configuration/server";
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  type BackendSession,
  type BackendUser,
} from "@/lib/api";
import {
  LOCALE_COOKIE,
  localeAcceptLanguage,
  parseLocale,
} from "@/lib/i18n/config";

export { ACCESS_COOKIE, REFRESH_COOKIE };
export type { BackendSession, BackendUser };

type Envelope<T> = {
  success: boolean;
  data: T;
  error: { message: string } | null;
};

export function backendUrl() {
  return serverConfig().apiUrl;
}

export async function backendFetch<T>(
  path: string,
  init?: RequestInit & { token?: string | null },
) {
  const headers = new Headers(init?.headers);
  try {
    forwardClientIp(headers, await requestHeaders());
  } catch {
    // Background jobs have no incoming request and use their own network IP.
    headers.delete("X-Forwarded-For");
  }
  if (!headers.has("Content-Type") && init?.body && !(init.body instanceof FormData))
    headers.set("Content-Type", "application/json");
  if (init?.token) headers.set("Authorization", `Bearer ${init.token}`);
  if (!headers.has("Accept-Language")) {
    let locale = parseLocale(null);
    try {
      const jar = await cookies();
      locale = parseLocale(jar.get(LOCALE_COOKIE)?.value);
    } catch {
      // Unit tests and other non-request callers have no cookie store.
    }
    headers.set("Accept-Language", localeAcceptLanguage(locale));
  }
  let response: Response;
  try {
    response = await fetch(`${backendUrl()}/${path.replace(/^\//, "")}`, {
      ...init,
      headers,
      cache: "no-store",
    });
  } catch {
    return {
      ok: false as const,
      status: 503,
      data: null as T | null,
      message: "Could not reach the API on port 4000.",
    };
  }
  const body = (await response.json().catch(() => null)) as Envelope<T> | null;
  return {
    ok: response.ok && Boolean(body?.success),
    status: response.status,
    data: body?.success ? body.data : null,
    message: body?.error?.message ?? "The API request failed.",
  };
}

export async function writeBackendSession(session: BackendSession) {
  const jar = await cookies();
  const base = {
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
  };
  jar.set(ACCESS_COOKIE, session.accessToken, { ...base, maxAge: session.expiresIn });
  jar.set(REFRESH_COOKIE, session.refreshToken, { ...base, maxAge: session.refreshExpiresIn });
}

export async function clearBackendSession() {
  const jar = await cookies();
  jar.delete(ACCESS_COOKIE);
  jar.delete(REFRESH_COOKIE);
}

// React's cache is scoped to the current server render, never shared by users.
export const readBackendUser = cache(async function readBackendUser() {
  const jar = await cookies();
  let token = jar.get(ACCESS_COOKIE)?.value;
  let me = token ? await backendFetch<BackendUser>("auth/me", { token }) : { ok: false, status: 401, data: null, message: "" };
  if (me.status === 401) {
    const refreshToken = jar.get(REFRESH_COOKIE)?.value;
    if (!refreshToken) return null;
    const refreshed = await backendFetch<BackendSession>("auth/refresh", {
      method: "POST",
      body: JSON.stringify({ refreshToken }),
    });
    if (!refreshed.ok || !refreshed.data) return null;
    try {
      await writeBackendSession(refreshed.data);
    } catch {
      // Rendering cannot always persist cookies. This request still uses the new token.
    }
    token = refreshed.data.accessToken;
    me = await backendFetch<BackendUser>("auth/me", { token });
  }
  return me.ok ? me.data : null;
});
