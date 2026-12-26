import { type NextRequest, NextResponse } from "next/server";

import { ACCESS_COOKIE, apiUrl } from "@/lib/api";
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
  return apiUrl();
}

// Nest signs this cookie with JWT_SECRET from its environment and checks it on auth/me.
async function hasNestSession(request: NextRequest) {
  const token = request.cookies.get(ACCESS_COOKIE)?.value;
  if (!token) return false;
  try {
    const response = await fetch(`${backendUrl()}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  if (isRootPath(pathname)) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = ROUTES.home;
    redirectUrl.search = "";
    return NextResponse.redirect(redirectUrl);
  }

  const signedIn = await hasNestSession(request);
  const protectedPath = isProtectedPath(pathname);

  if (protectedPath && !signedIn) {
    if (request.headers.has("next-action")) return continueWithSession(request);
    return redirectToLogin(request);
  }

  if (signedIn && isAuthPath(pathname) && !isAdminLogin(pathname)) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = ROUTES.home;
    redirectUrl.search = "";
    return NextResponse.redirect(redirectUrl);
  }

  return continueWithSession(request);
}
