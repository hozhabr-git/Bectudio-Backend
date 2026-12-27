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
import { localeDir } from "@/lib/i18n/config";
import { getAdminRequestLocale } from "@/lib/i18n/get-locale";
import { LocaleProvider } from "@/lib/i18n/locale-provider";

export const metadata: Metadata = {
  title: "Admin sign in",
};

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string; next?: string }>;
}) {
  const params = await searchParams;
  const adminLocale = await getAdminRequestLocale();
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
    <LocaleProvider locale={adminLocale}>
      <div dir={localeDir(adminLocale)} lang={adminLocale}>
        <AuthShell languageScope="admin">
          <AdminLoginForm message={params.message} nextPath={requested} />
        </AuthShell>
      </div>
    </LocaleProvider>
  );
}
