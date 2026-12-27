import type { Metadata } from "next";

import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  getCurrentUser,
  getUserProfileByAuthUserId,
} from "@/features/auth/queries";
import { ensureUserProfile } from "@/features/auth/profile";
import { buildInvitationAcceptPath } from "@/features/invitations/schema";
import { AcceptInvitationForm } from "@/features/invitations/components/AcceptInvitationForm";
import { AcceptInvitationPrompt } from "@/features/invitations/components/AcceptInvitationPrompt";
import { getRequestLocale } from "@/lib/i18n/get-locale";
import { translate } from "@/lib/i18n/translate";

export const metadata: Metadata = {
  title: "Accept Invitation",
};

export const dynamic = "force-dynamic";

export default async function AcceptInvitationPage({
  searchParams,
}: {
  searchParams: Promise<{ key?: string }>;
}) {
  const params = await searchParams;
  const rawKey = typeof params.key === "string" ? params.key.trim() : "";
  const acceptPath = rawKey ? buildInvitationAcceptPath(rawKey) : "/invite/accept";
  const user = await getCurrentUser();
  const locale = await getRequestLocale();

  if (!rawKey) {
    return (
      <main className="ds-page-gutter min-h-svh bg-background py-10 text-foreground">
        <section className="mx-auto w-full max-w-2xl">
          <Card>
            <CardHeader>
              <CardTitle>{translate(locale, "invite.title")}</CardTitle>
              <CardDescription>
                {translate(locale, "invite.missingLink")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Alert variant="destructive">
                <AlertDescription>{translate(locale, "invite.missingKey")}</AlertDescription>
              </Alert>
            </CardContent>
          </Card>
        </section>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="ds-page-gutter min-h-svh bg-background py-10 text-foreground">
        <section className="mx-auto w-full max-w-2xl">
          <AcceptInvitationPrompt acceptPath={acceptPath} />
        </section>
      </main>
    );
  }

  let profile = await getUserProfileByAuthUserId(user.id);

  if (!profile) {
    await ensureUserProfile(user);
    profile = await getUserProfileByAuthUserId(user.id);
  }

  if (!profile) {
    throw new Error("Authenticated user profile could not be loaded.");
  }

  return (
    <main className="ds-page-gutter min-h-svh bg-background py-10 text-foreground">
      <section className="mx-auto w-full max-w-2xl">
        <AcceptInvitationForm
          email={user.email ?? profile.email}
          rawKey={rawKey}
        />
      </section>
    </main>
  );
}
