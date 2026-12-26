"use client";

import { useActionState } from "react";
import { MailCheckIcon, MailWarningIcon } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { CopyButton } from "@/components/ui/copy-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/features/auth/components/SubmitButton";
import { createSpecialistInvitationAction } from "@/features/invitations/actions";
import { initialSpecialistInvitationFormState } from "@/features/invitations/schema";
import type { SpecialistInvitationContext } from "@/features/invitations/types";

export function SpecialistInvitationForm({
  context,
}: {
  context: SpecialistInvitationContext;
}) {
  const [state, formAction] = useActionState(
    createSpecialistInvitationAction,
    initialSpecialistInvitationFormState,
  );
  return (
    <div className="w-full max-w-lg space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Invite a brand owner</h2>
          </CardTitle>
          <CardDescription>
            Send a time-limited, email-bound invitation to join{" "}
            {context.brandName} as an owner.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={formAction} className="space-y-4">
            {state.status === "error" ? (
              <Alert variant="destructive">
                <AlertDescription>{state.message}</AlertDescription>
              </Alert>
            ) : null}

            <div className="space-y-2">
              <Label htmlFor="target_email">Owner email</Label>
              <Input
                autoComplete="email"
                id="target_email"
                name="target_email"
                placeholder="specialist@example.com"
                required
                type="email"
              />
            </div>

            <SubmitButton
              idleLabel="Send invitation"
              pendingLabel="Sending"
            />
          </form>
        </CardContent>
      </Card>

      {state.status === "success" ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {state.warning ? (
                <MailWarningIcon className="size-4" />
              ) : (
                <MailCheckIcon className="size-4" />
              )}
              Invitation created
            </CardTitle>
            <CardDescription>{state.message}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {state.warning ? (
              <Alert>
                <MailWarningIcon className="size-4" />
                <AlertTitle>Email delivery warning</AlertTitle>
                <AlertDescription>{state.warning}</AlertDescription>
              </Alert>
            ) : null}

            {state.invitationUrl ? (
              <div className="space-y-2">
                <Label htmlFor="invitation_url">One-time invitation link</Label>
                <div className="flex items-center gap-2">
                  <Input
                    aria-label="One-time invitation link"
                    className="flex-1"
                    id="invitation_url"
                    readOnly
                    value={state.invitationUrl}
                  />
                  <CopyButton ariaLabel="Copy invitation link" value={state.invitationUrl} />
                </div>
              </div>
            ) : null}

            <div className="grid gap-3 text-sm text-muted-foreground sm:grid-cols-2">
              <p>
                Prefix:{" "}
                <span className="font-mono text-foreground">
                  {state.accessKey.keyPrefix}
                </span>
              </p>
              <p>
                Role:{" "}
                <span className="font-mono text-foreground">
                  {state.accessKey.targetRole}
                </span>
              </p>
              {state.resendEmailId ? (
                <p>
                  Resend id:{" "}
                  <span className="font-mono text-foreground">
                    {state.resendEmailId}
                  </span>
                </p>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
