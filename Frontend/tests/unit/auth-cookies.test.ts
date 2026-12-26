import { describe, expect, it } from "vitest";

import {
  appendHostOnlyCookieClears,
  authCookiesFromHeader,
  authStorageKey,
  duplicateAuthCookieNames,
  readBestAccessToken,
} from "@/lib/supabase/auth-cookies";

function jwt(expSeconds: number) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256" })).toString(
    "base64url",
  );
  const payload = Buffer.from(JSON.stringify({ exp: expSeconds, sub: "user" })).toString(
    "base64url",
  );
  return `${header}.${payload}.sig`;
}

function sessionCookie(expSeconds: number) {
  return `base64-${Buffer.from(
    JSON.stringify({
      access_token: jwt(expSeconds),
      refresh_token: `refresh-${expSeconds}`,
      expires_at: expSeconds,
    }),
  ).toString("base64url")}`;
}

describe("brand host auth cookies", () => {
  const storageKey = "sb-project-auth-token";

  it("names the cookie the same way Supabase does", () => {
    expect(authStorageKey("https://project.supabase.co")).toBe(
      "sb-project-auth-token",
    );
    expect(authStorageKey("http://127.0.0.1:54321")).toBe("sb-127-auth-token");
  });

  it("keeps every copy from the raw Cookie header", () => {
    const cookies = authCookiesFromHeader(
      `${storageKey}=stale; theme=dark; ${storageKey}=fresh`,
    );
    expect(
      cookies
        .filter((cookie) => cookie.name === storageKey)
        .map((cookie) => cookie.value),
    ).toEqual(["stale", "fresh"]);
  });

  it("uses the session that expires later when the host sends two copies", () => {
    const now = 1_700_000_000_000;
    const stale = sessionCookie(Math.floor(now / 1000) - 60);
    const fresh = sessionCookie(Math.floor(now / 1000) + 3600);
    const token = readBestAccessToken(
      [
        { name: storageKey, value: fresh },
        { name: storageKey, value: stale },
      ],
      storageKey,
      now,
    );
    expect(token).toBe(jwt(Math.floor(now / 1000) + 3600));
    expect(
      duplicateAuthCookieNames(
        [
          { name: storageKey, value: fresh },
          { name: storageKey, value: stale },
        ],
        storageKey,
      ),
    ).toEqual([storageKey]);
  });

  it("does not return an expired access token", () => {
    const now = 1_700_000_000_000;
    expect(
      readBestAccessToken(
        [
          {
            name: storageKey,
            value: sessionCookie(Math.floor(now / 1000) - 10),
          },
        ],
        storageKey,
        now,
      ),
    ).toBeNull();
  });

  it("adds a host-only clear without replacing the parent-domain cookie", () => {
    const headers = new Headers();
    headers.append(
      "set-cookie",
      `${storageKey}=fresh; Path=/; Domain=.bextudio.com`,
    );
    appendHostOnlyCookieClears({ headers }, [storageKey, "not-a-cookie"]);
    const setCookies = headers.getSetCookie();
    expect(setCookies).toHaveLength(2);
    expect(setCookies[0]).toContain("Domain=.bextudio.com");
    expect(setCookies[1]).toBe(`${storageKey}=; Path=/; Max-Age=0; SameSite=Lax`);
  });
});
