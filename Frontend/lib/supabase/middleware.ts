import { type NextRequest, NextResponse } from "next/server";

import { ACCESS_COOKIE, REFRESH_COOKIE, type BackendSession, apiUrl } from "@/lib/api";
import { forwardClientIp } from "@/lib/backend/client-ip";
import { tenantSlugFromHost } from "@/features/tenant/host";
import { ROUTES, APP_ROOT_SEGMENTS } from "@/lib/routes";

const adminPathPrefix = "/admin";
const adminLoginPath = "/admin/login";
const userLoginPath = "/login";
const userAuthPathPrefixes = ["/login", "/register"];

function isRootPath(pathname: string) {
  return pathname === "/";
}

function isPrefixedPath(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function isAdminArea(pathname: string) {
  return isPrefixedPath(pathname, adminPathPrefix);
}

function isAdminLogin(pathname: string) {
  return pathname === adminLoginPath || pathname.startsWith(`${adminLoginPath}/`);
}

// Protected user-facing pages use top-level URLs across several route groups,
// so their first path segment is the discriminator.
function isAppPath(pathname: string) {
  const firstSegment = pathname.split("/").filter(Boolean)[0];
  return firstSegment !== undefined && APP_ROOT_SEGMENTS.has(firstSegment);
}

function isProtectedPath(pathname: string) {
  if (isAppPath(pathname)) {
    return true;
  }
  return isAdminArea(pathname) && !isAdminLogin(pathname);
}

function isAuthPath(pathname: string) {
  if (isAdminLogin(pathname)) {
    return true;
  }
  return userAuthPathPrefixes.some((prefix) => isPrefixedPath(pathname, prefix));
}

function continueWithSession(request: NextRequest) {
  const headers = new Headers(request.headers);
  const slug = tenantSlugFromHost(
    request.headers.get("x-forwarded-host") ?? request.headers.get("host"),
  );
  if (slug) headers.set("x-tenant-slug", slug);
  else headers.delete("x-tenant-slug");
  return NextResponse.next({ request: { headers } });
}

function redirectToLogin(request: NextRequest) {
  const redirectUrl = request.nextUrl.clone();
  const adminDestination = isAdminArea(request.nextUrl.pathname);
  redirectUrl.pathname = adminDestination ? adminLoginPath : userLoginPath;
  redirectUrl.search = "";
  redirectUrl.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(redirectUrl);
}

function backendUrl() {
  return (process.env.BACKEND_URL || apiUrl()).replace(/\/$/, "");
}

// Coalesce simultaneous page/prefetch renewals of the same single-use token.
// Entries exist only while the request is in flight; no cross-user session cache.
const renewals = new Map<string, Promise<BackendSession | null>>();
function renewSession(request: NextRequest, refreshToken: string) {
  const pending = renewals.get(refreshToken);
  if (pending) return pending;
  const work = (async () => {
    try {
      const headers = new Headers({ "Content-Type": "application/json" });
      forwardClientIp(headers, request.headers);
      const response = await fetch(`${backendUrl()}/auth/refresh`, {
        method: "POST", headers, body: JSON.stringify({ refreshToken }),
        cache: "no-store", signal: AbortSignal.timeout(5_000),
      });
      if (!response.ok) return null;
      const payload = await response.json() as { success?: boolean; data?: BackendSession };
      const data = payload.data;
      return payload.success && data?.accessToken && data.refreshToken && data.expiresIn > 0 && data.refreshExpiresIn > 0 ? data : null;
    } catch { return null; }
  })();
  renewals.set(refreshToken, work);
  void work.finally(() => renewals.delete(refreshToken));
  return work;
}

// Validate at the API, and renew before rendering so every server component
// and the browser see the same fresh session on this request.
async function hasNestSession(request: NextRequest): Promise<{ signedIn: boolean; renewed?: BackendSession }> {
  const token = request.cookies.get(ACCESS_COOKIE)?.value;
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (token) {
    try {
      const headers = new Headers({ Authorization: `Bearer ${token}` });
      forwardClientIp(headers, request.headers);
      const response = await fetch(`${backendUrl()}/auth/me`, {
        headers, cache: "no-store", signal: AbortSignal.timeout(5_000),
      });
      if (response.ok) return { signedIn: true };
      // Do not rotate credentials on temporary API failures or rate limits.
      if (response.status !== 401) return { signedIn: false };
    } catch { return { signedIn: false }; }
  }
  if (!refreshToken) return { signedIn: false };
  const renewed = await renewSession(request, refreshToken);
  if (!renewed) return { signedIn: false };
  request.cookies.set(ACCESS_COOKIE, renewed.accessToken);
  request.cookies.set(REFRESH_COOKIE, renewed.refreshToken);
  return { signedIn: true, renewed };
}

function persistRenewal(response: NextResponse, session?: BackendSession) {
  if (!session) return response;
  // Match the existing browser API client, which sends the access cookie as
  // a Bearer token. HttpOnly requires migrating that client to a server proxy.
  const options = { path: "/", sameSite: "lax" as const, secure: process.env.NODE_ENV === "production" };
  response.cookies.set(ACCESS_COOKIE, session.accessToken, { ...options, maxAge: session.expiresIn });
  response.cookies.set(REFRESH_COOKIE, session.refreshToken, { ...options, maxAge: session.refreshExpiresIn });
  return response;
}

export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  if (isRootPath(pathname)) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = ROUTES.home;
    redirectUrl.search = "";
    return NextResponse.redirect(redirectUrl);
  }

  const { signedIn, renewed } = await hasNestSession(request);
  const protectedPath = isProtectedPath(pathname);

  if (protectedPath && !signedIn) {
    if (request.headers.has("next-action")) return continueWithSession(request);
    return redirectToLogin(request);
  }

  // A tenant mismatch must be able to render the login form without deleting
  // cookies from a Server Component or bouncing back into the same layout.
  const tenantReauthentication = pathname === userLoginPath &&
    request.nextUrl.searchParams.get("reason") === "tenant-access";
  if (signedIn && isAuthPath(pathname) && !isAdminLogin(pathname) && !tenantReauthentication) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = ROUTES.home;
    redirectUrl.search = "";
    return persistRenewal(NextResponse.redirect(redirectUrl), renewed);
  }

  return persistRenewal(continueWithSession(request), renewed);
}
