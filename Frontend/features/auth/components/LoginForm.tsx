"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type FormEvent } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { GoogleSignInButton } from "@/features/auth/components/GoogleSignInButton";
import { SubmitButton } from "@/features/auth/components/SubmitButton";
import { sanitizeRedirectPath } from "@/features/auth/redirects";
import { api, type BackendSession } from "@/lib/api";
import { useI18n } from "@/lib/i18n/locale-provider";

export function LoginForm({
  nextPath,
  message,
}: {
  nextPath: string;
  message?: string;
}) {
  const { t } = useI18n();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const registerHref =
    nextPath === "/home"
      ? "/register"
      : `/register?next=${encodeURIComponent(nextPath)}`;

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
    window.location.assign(sanitizeRedirectPath(nextPath));
  }

  return (
    <>
      <div className="rounded-lg border border-border bg-card px-8 py-10 shadow-xs">
        <div className="flex flex-col gap-10">
          <div className="flex items-center justify-center">
            <Image
              alt="Bextudio"
              height={16}
              src="/square-sign.png"
              unoptimized
              width={16}
              className="me-1.5 size-5"
            />
            <span className="text-sm font-semibold tracking-wider">
              Bextudio
            </span>
          </div>

          <div className="flex flex-col gap-4">
            <h1 className="text-2xl font-semibold">{t("auth.signIn")}</h1>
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
            <GoogleSignInButton nextPath={nextPath} />
          </div>

          <div className="relative">
            <Separator />
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-card px-2 text-xs text-muted-foreground">
              {t("auth.or")}
            </span>
          </div>

          <form method="post" className="flex flex-col gap-4" onSubmit={onSubmit}>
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
              <div className="flex items-center justify-between">
                <Label htmlFor="password">{t("auth.password")}</Label>
                <Link
                  className="text-sm text-foreground underline"
                  href="/forgot-password"
                >
                  {t("auth.forgotPassword")}
                </Link>
              </div>
              <Input
                autoComplete="current-password"
                id="password"
                minLength={6}
                name="password"
                required
                type="password"
              />
            </div>
            <div className="mt-6 flex flex-col gap-6">
              <SubmitButton idleLabel={t("auth.login")} pending={pending} pendingLabel={t("auth.loggingIn")} />
              <p className="text-center text-sm text-card-foreground">
                {t("auth.noAccount")}{" "}
                <Link className="text-foreground underline" href={registerHref}>
                  {t("auth.signUp")}
                </Link>
              </p>
            </div>
          </form>
        </div>
      </div>

      <p className="mt-6 text-center text-xs leading-4 text-muted-foreground">
        {t("auth.termsLead")}{" "}
        <Link className="underline" href="/terms">
          {t("auth.terms")}
        </Link>{" "}
        {t("auth.and")}{" "}
        <Link className="underline" href="/privacy">
          {t("auth.privacy")}
        </Link>
      </p>
    </>
  );
}
