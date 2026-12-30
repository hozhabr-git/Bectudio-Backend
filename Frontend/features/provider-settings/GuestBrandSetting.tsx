"use client";
import { useState } from "react";
import { DSCard } from "@/components/ds/Card";
import { useI18n } from "@/lib/i18n/locale-provider";

export function GuestBrandSetting({ brandId, isGuest, canManage }: { brandId: string; isGuest: boolean; canManage: boolean }) {
  const { locale } = useI18n();
  const fa = locale === "fa";
  const [guest, setGuest] = useState(isGuest);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  async function change(value: boolean) {
    setPending(true); setError(""); setSaved(false);
    try {
      const response = await fetch(`/api/settings/brands/${brandId}/guest`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isGuest: value }),
      });
      if (!response.ok) throw new Error();
      setGuest(value); setSaved(true);
    } catch { setError(fa ? "وضعیت مهمان ذخیره نشد؛ دوباره تلاش کنید." : "Could not save guest status. Try again."); }
    finally { setPending(false); }
  }
  return <DSCard className="space-y-3 p-5 sm:p-6">
    {canManage ? <label className="flex cursor-pointer items-center gap-3 font-semibold">
      <input type="checkbox" className="size-5 accent-primary" checked={guest} disabled={pending} onChange={event => void change(event.target.checked)} />
      {fa ? "برند مهمان" : "Guest brand"}
    </label> : <h3 className="font-semibold">{guest ? (fa ? "برند مهمان" : "Guest brand") : (fa ? "کلیدهای اختصاصی برند" : "Brand-owned keys")}</h3>}
    <p className="text-sm leading-7 text-muted-foreground">{guest
      ? (fa ? "منبع کلید: کلیدهای سرور بکس‌استودیو. کلیدهای سرور در اختیار کاربران قرار نمی‌گیرند." : "Key source: Bextudio’s server keys. Server keys are never shared with users.")
      : (fa ? "منبع کلید: کلیدهای اختصاصی برند. کلید ارائه‌دهندگان موردنیاز را در پایین ثبت کنید." : "Key source: this brand’s own keys. Add keys for the required providers below.")}</p>
    {canManage && <p className="text-xs leading-6 text-muted-foreground">{fa ? "فقط مدیر می‌تواند وضعیت مهمان را تغییر دهد. تغییر این گزینه، کلیدهای ذخیره‌شده را حذف نمی‌کند." : "Only administrators can change guest status. Changing this option does not delete saved keys."}</p>}
    {saved && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{fa ? "وضعیت مهمان ذخیره شد." : "Guest status saved."}</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </DSCard>;
}
