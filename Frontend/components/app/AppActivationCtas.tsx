"use client";

import { useState, type FormEvent } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Textarea } from "@/components/ui/textarea";
import { SubmitButton } from "@/features/auth/components/SubmitButton";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n/locale-provider";

export function AppActivationCtas() {
  const { t } = useI18n();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    const message = String(new FormData(event.currentTarget).get("message") ?? "");
    const result = await api("me/demo-requests", {
      method: "POST",
      body: JSON.stringify({ message }),
    });
    setPending(false);
    if (!result.ok) {
      setError(result.message || t("inactive.demoFailed"));
      return;
    }
    setSuccess(t("inactive.demoSent"));
  }

  if (success) {
    return (
      <Alert>
        <AlertDescription>{success}</AlertDescription>
      </Alert>
    );
  }

  return (
    <form className="flex w-full flex-col gap-2" onSubmit={onSubmit}>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <Textarea
        aria-label={t("inactive.demoPlaceholder")}
        maxLength={1000}
        name="message"
        placeholder={t("inactive.demoPlaceholder")}
        rows={3}
      />
      <SubmitButton
        idleLabel={t("inactive.requestDemo")}
        pending={pending}
        pendingLabel={t("inactive.submitting")}
      />
    </form>
  );
}
