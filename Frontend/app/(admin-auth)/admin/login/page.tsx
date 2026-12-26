import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { AuthShell } from "@/features/auth/components/AuthShell";
import { AdminLoginForm } from "@/features/auth/components/AdminLoginForm";
import {
  getCurrentUser,
  getUserProfileByAuthUserId,
} from "@/features/auth/queries";
import {
  isAdminPath,
  postLoginPathCookie,
  resolveRoleDestination,
  sanitizeRedirectPath,
} from "@/features/auth/redirects";

export const metadata: Metadata = {
  title: "Admin sign in",
};

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string; next?: string }>;
}) {
  const params = await searchParams;
  const requestedFromQuery = params.next ? sanitizeRedirectPath(params.next) : null;
  const adminNext =
    requestedFromQuery && isAdminPath(requestedFromQuery) && requestedFromQuery !== "/admin/login"
      ? requestedFromQuery
      : null;
  const requested =
    adminNext ?? (await cookies()).get(postLoginPathCookie)?.value ?? null;

  const user = await getCurrentUser();
  if (user) {
    const profile = await getUserProfileByAuthUserId(user.id);
    redirect(resolveRoleDestination(profile?.global_role, requested));
  }

  return (
    <AuthShell>
      <AdminLoginForm message={params.message} nextPath={requested} />
    </AuthShell>
  );
}
