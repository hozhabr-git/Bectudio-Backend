import { Suspense } from "react";

import { AdminBackBar } from "@/components/app/AdminBackBar";
import { AdminSidebar } from "@/components/app/AdminSidebar";
import { LanguageSwitcher } from "@/components/app/LanguageSwitcher";
import { AuthOutlet } from "@/components/auth/AuthOutlet";
import { AdminThemeProvider, AdminThemeToggle } from "@/components/app/AdminTheme";
import { NotificationsBell } from "@/components/app/NotificationsBell";
import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import { requireUserProfile } from "@/features/auth/queries";
import { isPlatformOwnerProfile } from "@/features/auth/roles";
import {
  getUnreadNotificationCount,
  listNotificationsForProfile,
} from "@/features/notifications/queries";
import { localeDir } from "@/lib/i18n/config";
import { getAdminRequestLocale } from "@/lib/i18n/get-locale";
import { LocaleProvider } from "@/lib/i18n/locale-provider";

export default async function AdminSectionLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Internal staff have no brand membership, so the client app shell (and its
  // bell) never renders for them — surface their INTERNAL_TEAM inbox here.
  const { profile } = await requireUserProfile("/admin");
  const platformOwner = isPlatformOwnerProfile(profile);
  const adminLocale = await getAdminRequestLocale();
  const access = await getBrandAccessSummaryForProfile(profile.id).catch(
    () => null,
  );
  const brandId =
    access?.status === "ACTIVE_ACCESS" ? (access.brandId ?? null) : null;
  const [notifications, unreadCount] = await Promise.all([
    listNotificationsForProfile({
      profileId: profile.id,
      globalRole: profile.global_role,
      brandId,
    }).catch(() => []),
    getUnreadNotificationCount({
      profileId: profile.id,
      globalRole: profile.global_role,
      brandId,
    }).catch(() => 0),
  ]);

  return (
    <LocaleProvider locale={adminLocale}>
      <div dir={localeDir(adminLocale)} lang={adminLocale}>
        <AuthOutlet nextPath="/admin">
          <AdminThemeProvider>
            <div className="flex min-h-svh flex-col md:flex-row">
              {platformOwner ? (
                <Suspense
                  fallback={
                    <aside className="hidden w-64 shrink-0 border-e border-border md:block" />
                  }
                >
                  <AdminSidebar />
                </Suspense>
              ) : null}
              <div className="min-w-0 flex-1">
                <AdminBackBar
                  actions={
                    <>
                      <LanguageSwitcher scope="admin" />
                      <AdminThemeToggle />
                      <NotificationsBell
                        notifications={notifications}
                        unreadCount={unreadCount}
                      />
                    </>
                  }
                />
                {children}
              </div>
            </div>
          </AdminThemeProvider>
        </AuthOutlet>
      </div>
    </LocaleProvider>
  );
}
