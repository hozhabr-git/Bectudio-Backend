"use client";

import { useState, type FormEvent } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/features/auth/components/SubmitButton";
import { api } from "@/lib/api";

export function AccessKeyRedemptionForm({
  initialRawKey = "",
}: {
  initialRawKey?: string;
}) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const redeemed = await api("me/brands", {
      method: "POST",
      body: JSON.stringify({ accessKey: String(form.get("accessKey") ?? "") }),
    });
    if (!redeemed.ok) {
      setPending(false);
      setError(redeemed.message || "That access key could not be redeemed.");
      return;
    }
    window.location.assign("/home");
  }

  return (
    <form
      aria-label="Access Key activation"
      className="space-y-3"
      onSubmit={onSubmit}
    >
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <div className="space-y-2">
        <Label htmlFor="accessKey">Access Key</Label>
        <Input
          autoComplete="off"
          defaultValue={initialRawKey}
          id="accessKey"
          name="accessKey"
          placeholder="Enter your Brand Access Key"
          required
          type="text"
        />
      </div>
      <SubmitButton idleLabel="Redeem Access Key" pending={pending} pendingLabel="Redeeming" />
      <p className="text-sm leading-6 text-muted-foreground">
        CREATE_BRAND and CLAIM_BRAND keys activate the secure brand workspace
        flow.
      </p>
    </form>
  );
}
