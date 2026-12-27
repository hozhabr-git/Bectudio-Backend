import { publicConfig } from "@/configuration/public";
import { readBrowserCookie as readCookie, writeBrowserCookie } from "@/helpers/session";
import {
  LOCALE_COOKIE,
  localeAcceptLanguage,
  parseLocale,
} from "@/lib/i18n/config";

export const ACCESS_COOKIE = "bextudio_access";
export const REFRESH_COOKIE = "bextudio_refresh";

export type BackendUser = {
  id: string;
  email: string;
  name: string;
  role: "admin" | "user";
  globalRole: "registered_user" | "platform_owner" | "supervisor" | "internal_specialist";
  superAdmin: boolean;
  createdAt: string;
};

export type BackendSession = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  refreshExpiresIn: number;
  user: BackendUser;
};

type Envelope<T> = {
  success?: boolean;
  data?: T;
  error?: { message?: string } | null;
};

const anonymousPaths = new Set(["auth/login", "auth/register", "auth/refresh", "auth/google", "public/locales"]);

export function apiUrl() {
  return publicConfig.apiUrl;
}

function routeOf(path: string) {
  return path.replace(/^\//, "").split("?")[0];
}

export function readApiToken(name = ACCESS_COOKIE) {
  return readCookie(name);
}

function writeApiCookie(name: string, value: string, maxAge: number) {
  writeBrowserCookie(name, value, maxAge);
}

export function setApiTokens(session: BackendSession) {
  writeApiCookie(ACCESS_COOKIE, session.accessToken, session.expiresIn);
  writeApiCookie(REFRESH_COOKIE, session.refreshToken, session.refreshExpiresIn);
}

export function removeApiTokens() {
  writeApiCookie(ACCESS_COOKIE, "", 0);
  writeApiCookie(REFRESH_COOKIE, "", 0);
}

export const persistBrowserSession = setApiTokens;
export const clearBrowserSession = removeApiTokens;
export const readBrowserCookie = readApiToken;
export const browserBackendUrl = apiUrl;

function isSession(value: unknown): value is BackendSession {
  return Boolean(
    value &&
      typeof value === "object" &&
      "accessToken" in value &&
      "refreshToken" in value &&
      "user" in value,
  );
}

export async function api<T>(
  path: string,
  init?: RequestInit & { token?: string | null; auth?: boolean },
  allowRefresh = true,
) {
  const route = routeOf(path);
  const headers = new Headers(init?.headers);
  if (init?.body && !(init.body instanceof FormData) && !headers.has("Content-Type"))
    headers.set("Content-Type", "application/json");
  const token = init?.auth === false || anonymousPaths.has(route) ? null : (init?.token ?? readApiToken());
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (!headers.has("Accept-Language")) {
    headers.set(
      "Accept-Language",
      localeAcceptLanguage(parseLocale(readCookie(LOCALE_COOKIE))),
    );
  }
  let response: Response;
  try {
    response = await fetch(`${apiUrl()}/${route}${path.includes("?") ? `?${path.split("?")[1]}` : ""}`, {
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
  if (route === "auth/logout") removeApiTokens();
  const body = (await response.json().catch(() => null)) as Envelope<T> | null;
  if (response.status === 401 && allowRefresh && !anonymousPaths.has(route) && route !== "auth/logout") {
    const refreshToken = readApiToken(REFRESH_COOKIE);
    if (refreshToken) {
      const refreshed = await api<BackendSession>(
        "auth/refresh",
        { method: "POST", body: JSON.stringify({ refreshToken }) },
        false,
      );
      if (refreshed.ok && refreshed.data) {
        setApiTokens(refreshed.data);
        return api<T>(path, init, false);
      }
      removeApiTokens();
    }
  }
  if (anonymousPaths.has(route) && body?.success && isSession(body.data)) setApiTokens(body.data);
  return {
    ok: response.ok && Boolean(body?.success),
    status: response.status,
    data: body?.success ? (body.data ?? null) : null,
    message: body?.error?.message ?? "The API request failed.",
  };
}

export const callBackend = api;

export async function signOutOfBackend() {
  const token = readApiToken();
  if (token) {
    await api("auth/logout", { method: "POST", token, body: "{}" });
  }
  removeApiTokens();
}
