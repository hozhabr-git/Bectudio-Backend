"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { recordLoginActivity } from "@/features/activity-log/user-events";
import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import { brandHostSlug, brandLoginUrl } from "@/features/tenant/host";
import { readRequestTenantSlug } from "@/features/tenant/request";
import { publicRequestOrigin } from "@/features/auth/origins";
import {
  postLoginPathCookie,
  resolveRoleDestination,
  sanitizeRedirectPath,
} from "@/features/auth/redirects";
import {
  validateLoginFormData,
  validateRegistrationFormData,
} from "@/features/auth/schemas";
import type { AuthFormState } from "@/features/auth/types";
import {
  checkRequestRateLimit,
  RATE_LIMITED_MESSAGE,
} from "@/lib/rate-limit";
import {
  ACCESS_COOKIE,
  backendFetch,
  clearBackendSession,
  writeBackendSession,
  type BackendSession,
  type BackendUser,
} from "@/lib/backend/api";
import type { UserProfile } from "@/features/auth/types";

function profileFromUser(user: BackendUser): UserProfile {
  const roles = {
    registered_user: "REGISTERED_USER",
    platform_owner: "PLATFORM_OWNER",
    supervisor: "SUPERVISOR",
    internal_specialist: "INTERNAL_SPECIALIST",
  } as const;
  return {
    id: user.id,
    auth_user_id: user.id,
    email: user.email,
    full_name: user.name,
    global_role: user.superAdmin ? "PLATFORM_OWNER" : roles[user.globalRole],
  };
}

function errorState(message: string): AuthFormState {
  return { status: "error", message };
}

async function takeRequestedAdminPath() {
  const jar = await cookies();
  const requested = jar.get(postLoginPathCookie)?.value ?? null;
  jar.delete(postLoginPathCookie);
  return requested;
}

export async function login(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const validation = validateLoginFormData(formData);

  if (validation.error || !validation.data) {
    return errorState(validation.error ?? "Invalid login details.");
  }

  const rateLimit = await checkRequestRateLimit({
    bucket: "auth.login",
    identifiers: [validation.data.email],
    limit: 10,
    windowSeconds: 60,
  });

  if (!rateLimit.allowed) {
    return errorState(RATE_LIMITED_MESSAGE);
  }

  const adminSignIn = formData.get("surface") === "admin";
  const nextPath = sanitizeRedirectPath(formData.get("next"));
  const signedIn = await backendFetch<BackendSession>("auth/login", {
    method: "POST",
    body: JSON.stringify(validation.data),
  });

  if (!signedIn.ok || !signedIn.data) {
    return errorState(signedIn.message || "Invalid email or password.");
  }

  await writeBackendSession(signedIn.data);
  const profile = profileFromUser(signedIn.data.user);

  let brandUrl: string | null = null;
  if (!adminSignIn) {
    const tenantSlug = await readRequestTenantSlug();
    const summary = await getBrandAccessSummaryForProfile(profile.id);

    if (tenantSlug) {
      const belongs =
        summary.status === "ACTIVE_ACCESS" &&
        brandHostSlug(summary.brandName ?? "") === tenantSlug;

      if (!belongs) {
        await clearBackendSession();
        return errorState(`This account does not belong to ${tenantSlug}.`);
      }
    }

    brandUrl = brandLoginUrl({
      brandName: summary.brandName,
      currentOrigin: publicRequestOrigin(await headers()),
      nextPath,
    });
  }

  await recordLoginActivity(profile);
  if (brandUrl) redirect(brandUrl);

  if (adminSignIn) {
    redirect(
      resolveRoleDestination(profile.global_role, await takeRequestedAdminPath()),
    );
  }

  redirect(nextPath);
}

export async function register(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const validation = validateRegistrationFormData(formData);

  if (validation.error || !validation.data) {
    return errorState(validation.error ?? "Invalid registration details.");
  }

  const rateLimit = await checkRequestRateLimit({
    bucket: "auth.register",
    identifiers: [validation.data.email],
    limit: 5,
    windowSeconds: 15 * 60,
  });

  if (!rateLimit.allowed) {
    return errorState(RATE_LIMITED_MESSAGE);
  }

  const nextPath = sanitizeRedirectPath(formData.get("next"));
  const signedUp = await backendFetch<BackendSession>("auth/register", {
    method: "POST",
    body: JSON.stringify({
      email: validation.data.email,
      password: validation.data.password,
      name: validation.data.fullName || validation.data.email.split("@")[0] || "Member",
    }),
  });
  if (!signedUp.ok || !signedUp.data) {
    return errorState(signedUp.message || "We could not create that account.");
  }
  await writeBackendSession(signedUp.data);
  redirect(nextPath);
}

export async function signInWithGoogle(formData: FormData) {
  const adminSignIn = formData.get("surface") === "admin";
  const nextPath = sanitizeRedirectPath(formData.get("next"));
  const rateLimit = await checkRequestRateLimit({
    bucket: "auth.oauth",
    limit: 10,
    windowSeconds: 60,
  });

  if (!rateLimit.allowed) {
    const message = encodeURIComponent(RATE_LIMITED_MESSAGE);
    redirect(
      adminSignIn
        ? `/admin/login?message=${message}`
        : `/login?message=${message}&next=${encodeURIComponent(nextPath)}`,
    );
  }

  const message = encodeURIComponent("Google sign-in is handled by the API on port 4000 and is not configured.");
  redirect(
    adminSignIn
      ? `/admin/login?message=${message}`
      : `/login?message=${message}&next=${encodeURIComponent(nextPath)}`,
  );
}

export async function logout() {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (token) {
    await backendFetch("auth/logout", { method: "POST", token, body: "{}" });
  }
  await clearBackendSession();
  redirect("/login");
}
