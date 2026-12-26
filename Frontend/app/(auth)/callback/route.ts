import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";

import { recordLoginActivity } from "@/features/activity-log/user-events";
import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import {
  describeProfileProvisioningError,
  ensureUserProfile,
  logProfileProvisioningError,
} from "@/features/auth/profile";
import { brandHostSlug, brandLoginUrl } from "@/features/tenant/host";
import { readRequestTenantSlug } from "@/features/tenant/request";
import {
  postLoginPathCookie,
  resolveLoginPathForNext,
  resolveRoleDestination,
  sanitizeRedirectPath,
} from "@/features/auth/redirects";
import { hasPublicSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

function loginRedirect(
  request: NextRequest,
  message: string,
  nextPath = "/home",
  adminSignIn = false,
) {
  const redirectUrl = request.nextUrl.clone();
  redirectUrl.pathname = adminSignIn
    ? "/admin/login"
    : resolveLoginPathForNext(nextPath);
  redirectUrl.search = "";
  redirectUrl.searchParams.set("message", message);
  if (!adminSignIn) {
    redirectUrl.searchParams.set("next", sanitizeRedirectPath(nextPath));
  }
  return NextResponse.redirect(redirectUrl);
}

export async function GET(request: NextRequest) {
  if (!hasPublicSupabaseEnv()) {
    return loginRedirect(request, "Supabase is not configured.");
  }

  const requestUrl = request.nextUrl;
  const code = requestUrl.searchParams.get("code");
  const adminSignIn = requestUrl.searchParams.get("surface") === "admin";
  const nextPath = sanitizeRedirectPath(requestUrl.searchParams.get("next"));

  if (!code) {
    return loginRedirect(
      request,
      "The sign-in link is missing a code.",
      nextPath,
      adminSignIn,
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    return loginRedirect(
      request,
      "The sign-in link could not be verified.",
      nextPath,
      adminSignIn,
    );
  }

  let profile;
  try {
    profile = await ensureUserProfile(data.user);
  } catch (profileError) {
    logProfileProvisioningError({
      context: "callback",
      error: profileError,
      user: data.user,
    });
    await supabase.auth.signOut();
    const detail = describeProfileProvisioningError(profileError);
    return loginRedirect(
      request,
      `Profile setup failed - ${detail}`,
      nextPath,
      adminSignIn,
    );
  }

  let brandUrl: string | null = null;
  if (!adminSignIn) {
    const tenantSlug = await readRequestTenantSlug();
    const summary = await getBrandAccessSummaryForProfile(profile.id);

    if (tenantSlug) {
      const belongs =
        summary.status === "ACTIVE_ACCESS" &&
        brandHostSlug(summary.brandName ?? "") === tenantSlug;

      if (!belongs) {
        await supabase.auth.signOut();
        return loginRedirect(
          request,
          `This account does not belong to ${tenantSlug}.`,
          nextPath,
        );
      }
    }

    brandUrl = brandLoginUrl({
      brandName: summary.brandName,
      currentOrigin: request.nextUrl.origin,
      nextPath,
    });
  }

  await recordLoginActivity(profile);

  const jar = await cookies();
  const requested = jar.get(postLoginPathCookie)?.value ?? null;
  if (adminSignIn) {
    jar.delete(postLoginPathCookie);
  }

  if (brandUrl) return NextResponse.redirect(brandUrl);

  const redirectUrl = request.nextUrl.clone();
  redirectUrl.pathname = adminSignIn
    ? resolveRoleDestination(profile.global_role, requested)
    : nextPath;
  redirectUrl.search = "";
  return NextResponse.redirect(redirectUrl);
}
