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

export function RegisterForm({ nextPath = "/home" }: { nextPath?: string }) {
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
      setError(signedUp.message || "We could not create that account.");
      return;
    }
    window.location.assign(sanitizeRedirectPath(nextPath));
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1>Create account</h1>
        </CardTitle>
        <CardDescription>
          Register for identity access. Brand access is granted separately.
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
              <span className="bg-card px-2 text-muted-foreground">or</span>
            </div>
          </div>
          <form className="space-y-4" onSubmit={onSubmit}>
            <div className="space-y-2">
              <Label htmlFor="fullName">Full name</Label>
              <Input
                autoComplete="name"
                id="fullName"
                name="fullName"
                placeholder="Your name"
                type="text"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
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
              <Label htmlFor="password">Password</Label>
              <Input
                autoComplete="new-password"
                id="password"
                minLength={12}
                name="password"
                required
                type="password"
              />
            </div>
            <SubmitButton idleLabel="Create account" pending={pending} pendingLabel="Creating" />
          </form>
        </div>
        <p className="mt-4 text-center text-sm text-muted-foreground">
          Already registered?{" "}
          <Link className="text-foreground underline" href={loginHref}>
            Sign in
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
