/**
 * Session cookies on a brand host are shared with the parent domain
 * (`Domain=.bextudio.com`). Browsers then send that cookie AND any older
 * host-only cookie of the same name. Supabase reads the first one. If that
 * copy is a stale refresh token, the next request rotates nothing, Auth
 * replies "Refresh Token Not Found", and the client deletes the good session.
 */

export type AuthCookie = {
  name: string;
  value: string;
};

const BASE64_PREFIX = "base64-";

export function authStorageKey(supabaseUrl: string) {
  try {
    const hostname = new URL(supabaseUrl).hostname;
    const projectRef = hostname.split(".")[0];
    if (!projectRef) return null;
    return `sb-${projectRef}-auth-token`;
  } catch {
    return null;
  }
}

export function isAuthCookieName(name: string, storageKey: string) {
  return name === storageKey || name.startsWith(`${storageKey}.`);
}

function decodeAuthCookieValue(value: string) {
  const encoded = value.startsWith(BASE64_PREFIX)
    ? value.slice(BASE64_PREFIX.length)
    : value;
  const raw = value.startsWith(BASE64_PREFIX)
    ? Buffer.from(encoded, "base64url").toString("utf8")
    : value;
  try {
    JSON.parse(raw);
    return raw;
  } catch {
    return null;
  }
}

function accessTokenExpiryMs(token: string) {
  const payload = token.split(".")[1];
  if (!payload) return null;
  try {
    const claims = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as { exp?: unknown };
    return typeof claims.exp === "number" ? claims.exp * 1000 : null;
  } catch {
    return null;
  }
}

function sessionFromJson(json: string) {
  try {
    const session = JSON.parse(json) as {
      access_token?: unknown;
      expires_at?: unknown;
    };
    if (typeof session.access_token !== "string" || !session.access_token) {
      return null;
    }
    const expMs =
      typeof session.expires_at === "number"
        ? session.expires_at * 1000
        : accessTokenExpiryMs(session.access_token);
    if (expMs === null) return null;
    return { token: session.access_token, expMs };
  } catch {
    return null;
  }
}

function assembleSession(
  byName: Map<string, string[]>,
  storageKey: string,
  pick: "first" | "last",
) {
  const direct = byName.get(storageKey);
  if (direct?.length) {
    const value = pick === "last" ? direct[direct.length - 1] : direct[0];
    return value ? decodeAuthCookieValue(value) : null;
  }

  const parts: string[] = [];
  for (let index = 0; ; index += 1) {
    const chunk = byName.get(`${storageKey}.${index}`);
    if (!chunk?.length) break;
    const value = pick === "last" ? chunk[chunk.length - 1] : chunk[0];
    if (!value) break;
    parts.push(value);
  }
  if (parts.length === 0) return null;
  return decodeAuthCookieValue(parts.join(""));
}

/** Prefer the session whose access token expires latest. Returns it only while it is still valid. */
export function readBestAccessToken(
  cookies: readonly AuthCookie[],
  storageKey: string | null,
  now = Date.now(),
) {
  if (!storageKey) return null;
  const byName = new Map<string, string[]>();
  for (const cookie of cookies) {
    if (!isAuthCookieName(cookie.name, storageKey)) continue;
    const values = byName.get(cookie.name) ?? [];
    values.push(cookie.value);
    byName.set(cookie.name, values);
  }

  let best: { token: string; expMs: number } | null = null;
  for (const pick of ["first", "last"] as const) {
    const json = assembleSession(byName, storageKey, pick);
    if (!json) continue;
    const session = sessionFromJson(json);
    if (!session) continue;
    if (!best || session.expMs > best.expMs) best = session;
  }

  // Five seconds of clock skew. Inside this window the token can still be
  // verified locally, so callers must not spend the refresh token.
  if (!best || best.expMs <= now + 5_000) return null;
  return best.token;
}

/** Cookie jars collapse duplicate names. The raw header still has every copy. */
export function authCookiesFromHeader(cookieHeader: string | null) {
  if (!cookieHeader) return [];
  const cookies: AuthCookie[] = [];
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const name = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    try {
      value = decodeURIComponent(value);
    } catch {
      // Keep the raw value when it is not percent-encoded.
    }
    cookies.push({ name, value });
  }
  return cookies;
}

export function duplicateAuthCookieNames(
  cookies: readonly AuthCookie[],
  storageKey: string | null,
) {
  if (!storageKey) return [];
  const counts = new Map<string, number>();
  for (const cookie of cookies) {
    if (!isAuthCookieName(cookie.name, storageKey)) continue;
    counts.set(cookie.name, (counts.get(cookie.name) ?? 0) + 1);
  }
  return [...counts.entries()]
    .filter(([, count]) => count > 1)
    .map(([name]) => name);
}

/**
 * Drop a host-only auth cookie without touching the parent-domain cookie of
 * the same name. Next's cookie jar stores one entry per name, so this has to
 * be a second Set-Cookie header, not cookies.set().
 */
export function appendHostOnlyCookieClears(
  response: { headers: Headers },
  names: readonly string[],
) {
  for (const name of names) {
    if (!/^sb-[A-Za-z0-9-]+-auth-token(?:\.\d+)?$/.test(name)) continue;
    response.headers.append(
      "set-cookie",
      `${name}=; Path=/; Max-Age=0; SameSite=Lax`,
    );
  }
}
