"use client";
import { useState } from "react";
import { DSCard } from "@/components/ds/Card";
import { useI18n } from "@/lib/i18n/locale-provider";
import type { ProviderSetting } from "./catalog";
function ProviderToggle({ provider }: { provider: ProviderSetting }) {
  const { locale } = useI18n(); const fa = locale === "fa";
  const [enabled, setEnabled] = useState(provider.enabled);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function change(value: boolean) {
    setPending(true); setError("");
    try {
      const result = await fetch(`/api/settings/providers/${provider.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: value }) });
      if (!result.ok) throw new Error();
      setEnabled(value);
    } catch { setError(fa ? "تغییر ذخیره نشد؛ دوباره تلاش کنید." : "Could not save. Try again."); }
    finally { setPending(false); }
  }
  return <div className="rounded-xl border bg-background p-4"><label className="flex cursor-pointer items-center justify-between gap-4"><span className="space-y-1"><bdi className="block font-medium">{provider.name}</bdi><span className="block text-xs text-muted-foreground">{enabled ? (fa ? "قابل انتخاب برای برندها" : "Available to brands") : (fa ? "غیرفعال" : "Disabled")}</span></span><input type="checkbox" role="switch" className="size-5 accent-primary" aria-label={provider.name} checked={enabled} disabled={pending} onChange={event => void change(event.target.checked)} /></label>{error && <p role="alert" className="mt-3 text-xs text-destructive">{error}</p>}</div>;
}
export function ProviderAvailability({ providers }: { providers: ProviderSetting[] }) {
  const { locale } = useI18n(); const fa = locale === "fa";
  return <DSCard className="space-y-5 p-5 sm:p-6"><header className="space-y-2"><h2 className="text-xl font-semibold">{fa ? "ارائه‌دهندگان مجاز" : "Available providers"}</h2><p className="text-sm leading-7 text-muted-foreground">{fa ? "مشخص کنید برندها برای کدام ارائه‌دهندگان بتوانند کلید API ثبت کنند. غیرفعال‌کردن، کلیدهای قبلی را حذف نمی‌کند." : "Choose which providers brands can configure. Disabling a provider does not delete existing keys."}</p></header><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{providers.map(provider => <ProviderToggle key={provider.id} provider={provider} />)}</div></DSCard>;
}
