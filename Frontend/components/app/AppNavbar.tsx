"use client";

import Image from "next/image";
import { ChevronDownIcon, LogOutIcon, UserIcon } from "lucide-react";

import { AppBreadcrumb } from "@/components/app/AppBreadcrumb";
import { LanguageSwitcher } from "@/components/app/LanguageSwitcher";
import { NotificationsBell } from "@/components/app/NotificationsBell";
import { PwaInstallButton } from "@/components/app/PwaInstallButton";
import { useI18n } from "@/lib/i18n/locale-provider";
import type { NotificationRecord } from "@/features/notifications/types";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { SignOutForm } from "@/features/auth/components/SignOutForm";

type AppNavbarProps = {
  userName: string;
  brandName: string | null;
  brandIconUrl: string | null;
  notifications: NotificationRecord[];
  unreadCount: number;
};

export function AppNavbar({
  userName,
  brandName,
  brandIconUrl,
  notifications,
  unreadCount,
}: AppNavbarProps) {
  const { t } = useI18n();

  return (
    <header
      className="relative z-40 flex min-h-[68px] shrink-0 flex-col items-center gap-2 border-b border-border bg-background px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] md:h-[68px] md:flex-row md:px-6 md:py-0"
    >
      <div className="hidden shrink-0 md:flex"><PwaInstallButton /></div>
      <div className="flex w-full min-w-0 flex-1 items-center justify-between gap-2 sm:gap-4">
        {/* Left: sidebar toggle + breadcrumb */}
        <div className="flex items-center gap-2">
          <SidebarTrigger className="-ms-1" />
          <div className="hidden sm:block"><AppBreadcrumb /></div>
        </div>

        {/* Right: notifications + profile */}
        <div className="flex items-center gap-2">
          {brandName ? (
            <span className="hidden max-w-48 truncate text-sm text-muted-foreground sm:inline">
              {brandName}
            </span>
          ) : null}
          <LanguageSwitcher />
          <NotificationsBell
            notifications={notifications}
            unreadCount={unreadCount}
          />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button className="gap-2 px-2" type="button" variant="ghost">
                <span className="flex size-8 items-center justify-center overflow-hidden rounded-full bg-secondary text-muted-foreground">
                  {brandIconUrl ? (
                    <Image
                      alt={brandName ?? "Brand"}
                      className="size-full object-cover"
                      height={32}
                      src={brandIconUrl}
                      unoptimized
                      width={32}
                    />
                  ) : (
                    <UserIcon className="size-4" />
                  )}
                </span>
                <span className="hidden text-sm sm:inline">{userName}</span>
                <ChevronDownIcon className="size-4 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuLabel className="truncate">
                {userName}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <SignOutForm>
                <DropdownMenuItem asChild>
                  <button className="w-full" type="submit">
                    <LogOutIcon />
                    {t("nav.signOut")}
                  </button>
                </DropdownMenuItem>
              </SignOutForm>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
