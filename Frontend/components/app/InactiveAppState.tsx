"use client";

import type { ReactNode } from "react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AppActivationCtas } from "@/components/app/AppActivationCtas";
import { AccessKeyRedemptionForm } from "@/features/access/components/AccessKeyRedemptionForm";
import { useI18n } from "@/lib/i18n/locale-provider";

export function InactiveAppState({
  assignedBrain,
  email,
  initialRawKey,
  signOutAction,
}: {
  assignedBrain?: string | null;
  email: string;
  initialRawKey?: string;
  signOutAction: ReactNode;
}) {
  const { t } = useI18n();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("inactive.title")}</CardTitle>
        <CardDescription>{t("common.signedInAs", { email })}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-3">
          <p className="text-base leading-7 text-foreground">
            {t("inactive.body")}
          </p>
          <p className="text-sm leading-6 text-muted-foreground">
            {t("inactive.identityOnly")}
          </p>
          {assignedBrain ? (
            <p className="text-sm font-medium text-foreground">
              {t("inactive.assignedBrain", { brain: assignedBrain })}
            </p>
          ) : null}
        </div>
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
          <AccessKeyRedemptionForm initialRawKey={initialRawKey} />
          <AppActivationCtas />
        </div>
        {signOutAction}
      </CardContent>
    </Card>
  );
}
