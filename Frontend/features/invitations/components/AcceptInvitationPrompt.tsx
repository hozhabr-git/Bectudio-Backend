"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useI18n } from "@/lib/i18n/locale-provider";

export function AcceptInvitationPrompt({
  acceptPath,
}: {
  acceptPath: string;
}) {
  const { t } = useI18n();
  const next = encodeURIComponent(acceptPath);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("invite.title")}</CardTitle>
        <CardDescription>{t("invite.prompt")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-3">
        <Button asChild>
          <Link href={`/login?next=${next}`}>{t("auth.signIn")}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={`/register?next=${next}`}>{t("auth.createAccount")}</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
