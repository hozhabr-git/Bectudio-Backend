"use client";

import { useState, type FormEvent } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Textarea } from "@/components/ui/textarea";
import { SubmitButton } from "@/features/auth/components/SubmitButton";
import { api } from "@/lib/api";

export function AppActivationCtas() {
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
      setError(result.message || "Demo request could not be submitted.");
      return;
    }
    setSuccess("Demo request submitted. Our team will reach out shortly.");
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
        aria-label="Optional message for the platform team"
        maxLength={1000}
        name="message"
        placeholder="Tell us briefly what you'd like to evaluate (optional)"
        rows={3}
      />
      <SubmitButton
        idleLabel="Request Demo Access"
        pending={pending}
        pendingLabel="Submitting"
      />
    </form>
  );
}
