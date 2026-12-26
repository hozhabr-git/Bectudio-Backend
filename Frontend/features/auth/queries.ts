import "server-only";

import type { User } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { cache } from "react";

import {
  ensureUserProfileExists,
  loadUserProfileByAuthUserId,
  logProfileProvisioningError,
} from "@/features/auth/profile";
import {
  isAdminPath,
  resolveLoginPathForNext,
  sanitizeRedirectPath,
} from "@/features/auth/redirects";
import { isPlatformOwnerProfile } from "@/features/auth/roles";
import { readBackendUser } from "@/lib/backend/api";
import type { UserProfile } from "@/features/auth/types";

function profileFromBackendUser(user: NonNullable<Awaited<ReturnType<typeof readBackendUser>>>): UserProfile {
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

const getCachedCurrentUser = cache(async (): Promise<User | null> => {
  const backendUser = await readBackendUser();
  if (!backendUser) return null;
  return { id: backendUser.id, email: backendUser.email } as User;
});

const getCachedVerifiedCurrentUser = cache(async () => {
  return getCachedCurrentUser();
});

export async function getCurrentUser() {
  return getCachedCurrentUser();
}

export const getUserProfileByAuthUserId = cache(async (authUserId: string) => {
  const backendUser = await readBackendUser();
  if (backendUser?.id === authUserId) return profileFromBackendUser(backendUser);
  return loadUserProfileByAuthUserId({
    authUserId,
    context: "getUserProfileByAuthUserId",
  });
});

export async function requireUser(nextPath = "/home") {
  const user = await getCurrentUser();

  if (!user) {
    const sanitized = sanitizeRedirectPath(nextPath);
    const loginPath = resolveLoginPathForNext(sanitized);
    if (isAdminPath(sanitized) && loginPath === "/admin/login") {
      redirect(`/admin/login?next=${encodeURIComponent(sanitized)}`);
    }
    redirect(`${loginPath}?next=${encodeURIComponent(sanitized)}`);
  }

  return user;
}

export async function requireUserProfile(nextPath = "/home") {
  const user = await requireUser(nextPath);
  let profile = await getUserProfileByAuthUserId(user.id);

  if (!profile) {
    const verifiedUser = await getCachedVerifiedCurrentUser();

    if (!verifiedUser) {
      const sanitized = sanitizeRedirectPath(nextPath);
      const loginPath = resolveLoginPathForNext(sanitized);
      if (isAdminPath(sanitized) && loginPath === "/admin/login") {
        redirect(`/admin/login?next=${encodeURIComponent(sanitized)}`);
      }
      redirect(`${loginPath}?next=${encodeURIComponent(sanitized)}`);
    }

    try {
      profile = await ensureUserProfileExists(verifiedUser);
    } catch (error) {
      logProfileProvisioningError({
        context: "requireUserProfile",
        error,
        user: verifiedUser,
      });
      throw error;
    }

    return { user: verifiedUser, profile };
  }

  if (!profile) {
    throw new Error("Authenticated user profile could not be loaded.");
  }

  return { user, profile };
}

export async function requirePlatformOwner(nextPath = "/admin") {
  const { user, profile } = await requireUserProfile(nextPath);

  if (!isPlatformOwnerProfile(profile)) {
    redirect("/home");
  }

  return { user: user as User, profile };
}
