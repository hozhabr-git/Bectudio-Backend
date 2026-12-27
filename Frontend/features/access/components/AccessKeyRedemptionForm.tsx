"use client";

import { useState, type FormEvent } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/features/auth/components/SubmitButton";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n/locale-provider";

export function AccessKeyRedemptionForm({
  initialRawKey = "",
}: {
  initialRawKey?: string;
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
    const redeemed = await api("me/brands", {
      method: "POST",
      body: JSON.stringify({ accessKey: String(form.get("accessKey") ?? "") }),
    });
    if (!redeemed.ok) {
      setPending(false);
      setError(redeemed.message || t("inactive.redeemFailed"));
      return;
    }
    window.location.assign("/home");
  }

  return (
    <form
      aria-label={t("inactive.redeem")}
      className="space-y-3"
      onSubmit={onSubmit}
    >
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <div className="space-y-2">
        <Label htmlFor="accessKey">{t("inactive.accessKey")}</Label>
        <Input
          autoComplete="off"
          defaultValue={initialRawKey}
          id="accessKey"
          name="accessKey"
          placeholder={t("inactive.accessKeyPlaceholder")}
          required
          type="text"
        />
      </div>
      <SubmitButton idleLabel={t("inactive.redeem")} pending={pending} pendingLabel={t("inactive.redeeming")} />
      <p className="text-sm leading-6 text-muted-foreground">
        {t("inactive.keyHint")}
      </p>
    </form>
  );
}
