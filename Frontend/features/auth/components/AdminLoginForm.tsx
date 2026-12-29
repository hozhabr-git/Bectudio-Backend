"use client";

import { useState, type FormEvent } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GoogleSignInButton } from "@/features/auth/components/GoogleSignInButton";
import { SubmitButton } from "@/features/auth/components/SubmitButton";
import { resolveRoleDestination } from "@/features/auth/redirects";
import { api, removeApiTokens, type BackendSession } from "@/lib/api";
import { useI18n } from "@/lib/i18n/locale-provider";

function staffDestination(session: BackendSession, requested?: string | null) {
  const user = session.user;
  if (user.superAdmin || user.globalRole === "platform_owner") {
    return resolveRoleDestination("PLATFORM_OWNER", requested);
  }
  if (user.globalRole === "supervisor") return resolveRoleDestination("SUPERVISOR", requested);
  if (user.globalRole === "internal_specialist") {
    return resolveRoleDestination("INTERNAL_SPECIALIST", requested);
  }
  return null;
}

export function AdminLoginForm({
  message,
  nextPath = null,
}: {
  message?: string;
  nextPath?: string | null;
}) {
  const { t } = useI18n();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const signedIn = await api<BackendSession>("auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: String(form.get("email") ?? ""),
        password: String(form.get("password") ?? ""),
      }),
    });
    if (!signedIn.ok || !signedIn.data) {
      setPending(false);
      setError(signedIn.message || t("auth.invalidCredentials"));
      return;
    }
    const destination = staffDestination(signedIn.data, nextPath);
    if (!destination) {
      removeApiTokens();
      setPending(false);
      setError(t("auth.ownerOnly"));
      return;
    }
    window.location.assign(destination);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1>{t("auth.adminSignIn")}</h1>
        </CardTitle>
        <CardDescription>
          {t("auth.adminHint")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {message ? (
            <Alert>
              <AlertDescription>{message}</AlertDescription>
            </Alert>
          ) : null}
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <GoogleSignInButton surface="admin" />
          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card px-2 text-muted-foreground">{t("auth.or")}</span>
            </div>
          </div>
          <form method="post" className="space-y-4" onSubmit={onSubmit}>
            <div className="space-y-2">
              <Label htmlFor="admin-email">{t("auth.email")}</Label>
              <Input
                autoComplete="email"
                id="admin-email"
                name="email"
                placeholder="admin@example.com"
                required
                type="email"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-password">{t("auth.password")}</Label>
              <Input
                autoComplete="current-password"
                id="admin-password"
                minLength={6}
                name="password"
                required
                type="password"
              />
            </div>
            <SubmitButton idleLabel={t("auth.signIn")} pending={pending} pendingLabel={t("auth.signingIn")} />
          </form>
        </div>
      </CardContent>
    </Card>
  );
}
