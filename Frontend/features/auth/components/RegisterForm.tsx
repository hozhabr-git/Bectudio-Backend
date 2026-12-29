"use client";

import Link from "next/link";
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
import { sanitizeRedirectPath } from "@/features/auth/redirects";
import { api, type BackendSession } from "@/lib/api";
import { useI18n } from "@/lib/i18n/locale-provider";

export function RegisterForm({ nextPath = "/home" }: { nextPath?: string }) {
  const { t } = useI18n();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const loginHref =
    nextPath === "/home"
      ? "/login"
      : `/login?next=${encodeURIComponent(nextPath)}`;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "");
    const fullName = String(form.get("fullName") ?? "").trim();
    const signedUp = await api<BackendSession>("auth/register", {
      method: "POST",
      body: JSON.stringify({
        email,
        password: String(form.get("password") ?? ""),
        name: fullName || email.split("@")[0] || "Member",
      }),
    });
    if (!signedUp.ok || !signedUp.data) {
      setPending(false);
      setError(signedUp.message || t("auth.registerFailed"));
      return;
    }
    window.location.assign(sanitizeRedirectPath(nextPath));
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1>{t("auth.createAccount")}</h1>
        </CardTitle>
        <CardDescription>
          {t("auth.registerHint")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <GoogleSignInButton nextPath={nextPath} />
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
              <Label htmlFor="fullName">{t("auth.fullName")}</Label>
              <Input
                autoComplete="name"
                id="fullName"
                name="fullName"
                placeholder={t("auth.yourName")}
                type="text"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">{t("auth.email")}</Label>
              <Input
                autoComplete="email"
                id="email"
                name="email"
                placeholder="you@example.com"
                required
                type="email"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">{t("auth.password")}</Label>
              <Input
                autoComplete="new-password"
                id="password"
                minLength={6}
                name="password"
                required
                type="password"
              />
            </div>
            <SubmitButton idleLabel={t("auth.createAccount")} pending={pending} pendingLabel={t("auth.creating")} />
          </form>
        </div>
        <p className="mt-4 text-center text-sm text-muted-foreground">
          {t("auth.alreadyRegistered")}{" "}
          <Link className="text-foreground underline" href={loginHref}>
            {t("auth.signIn")}
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
