"use client";
import { useState } from "react";
import { KeyRound, Trash2, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DSCard } from "@/components/ds/Card";
import { useI18n } from "@/lib/i18n/locale-provider";
import type { BrandProviderSetting } from "./catalog";
import { GuestBrandSetting } from "./GuestBrandSetting";

function ProviderKeyCard({ brandId, provider }: { brandId: string; provider: BrandProviderSetting }) {
  const { locale } = useI18n();
  const fa = locale === "fa";
  const [configured, setConfigured] = useState(provider.configured);
  const [key, setKey] = useState("");
  const [pending, setPending] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const inputId = `provider-key-${provider.id}`;
  async function save(remove = false) {
    setPending(true); setMessage(""); setError("");
    try {
      const response = await fetch(`/api/settings/brands/${brandId}/keys/${provider.id}`, {
        method: remove ? "DELETE" : "PUT",
        headers: { "Content-Type": "application/json" },
        ...(remove ? {} : { body: JSON.stringify({ apiKey: key }) }),
      });
      if (!response.ok) throw new Error();
      setConfigured(!remove); setKey(""); setConfirmRemove(false);
      setMessage(remove ? (fa ? "کلید حذف شد." : "Key removed.") : (fa ? "کلید با موفقیت ذخیره شد." : "Key saved."));
    } catch { setError(fa ? "ذخیره انجام نشد. قالب کلید و دسترسی خود را بررسی کنید و دوباره تلاش کنید." : "Could not save. Check the key format and your access, then try again."); }
    finally { setPending(false); }
  }
  return <DSCard className="space-y-5 p-5 sm:p-6" data-provider={provider.id}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="flex items-center gap-2 font-semibold"><KeyRound className="size-4 text-primary" /><bdi>{provider.name}</bdi></h3>
      <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs ${configured ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-muted text-muted-foreground"}`}>
        {configured && <CheckCircle2 className="size-3.5" />}{configured ? (fa ? "کلید ذخیره شده" : "Key saved") : (fa ? "بدون کلید" : "No key")}
      </span>
    </div>
    {!provider.enabled && <p className="text-sm text-muted-foreground">{fa ? "مدیر این ارائه‌دهنده را برای ثبت کلید غیرفعال کرده است." : "The administrator has disabled key configuration for this provider."}</p>}
    <form className="space-y-3" onSubmit={event => { event.preventDefault(); void save(); }}>
      <Label htmlFor={inputId}>{configured ? (fa ? "جایگزینی کلید" : "Replace key") : (fa ? "کلید API" : "API key")}</Label>
      <Input id={inputId} type="password" dir="ltr" autoComplete="off" spellCheck={false} autoCapitalize="none" value={key} onChange={event => setKey(event.target.value)} disabled={pending || !provider.enabled} maxLength={4096} placeholder={provider.id === "HIGGSFIELD" ? "KEY_ID:KEY_SECRET" : (fa ? "کلید خود را وارد کنید" : "Enter your key")} aria-describedby={`${inputId}-help`} />
      <p id={`${inputId}-help`} className="text-xs leading-6 text-muted-foreground">{provider.id === "HIGGSFIELD" ? (fa ? "شناسه و کلید محرمانهٔ Higgsfield را با علامت : بین آن‌ها وارد کنید." : "Enter your Higgsfield key ID and secret separated by a colon.") : (fa ? "کلید ذخیره‌شده نمایش داده نمی‌شود. برای تغییر، کلید جدید وارد کنید." : "Saved keys are never displayed. Enter a new key to replace one.")}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending || !provider.enabled || !key.trim()}>{pending ? (fa ? "در حال ذخیره…" : "Saving…") : (fa ? "ذخیرهٔ کلید" : "Save key")}</Button>
        {configured && <Button type="button" variant="outline" disabled={pending} onClick={() => setConfirmRemove(true)}><Trash2 className="size-4" />{fa ? "حذف کلید" : "Remove key"}</Button>}
      </div>
    </form>
    {confirmRemove && <div className="space-y-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3"><p className="text-sm">{fa ? "کلید ذخیره‌شدهٔ این برند حذف شود؟" : "Remove this brand’s saved key?"}</p><div className="flex gap-2"><Button variant="destructive" disabled={pending} onClick={() => void save(true)}>{fa ? "تأیید حذف" : "Confirm removal"}</Button><Button variant="ghost" disabled={pending} onClick={() => setConfirmRemove(false)}>{fa ? "انصراف" : "Cancel"}</Button></div></div>}
    {message && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{message}</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </DSCard>;
}
export function BrandProviderKeys({ brandId, brandName, providers, isGuest = false, canManageGuest = false }: { brandId: string; brandName: string; providers: BrandProviderSetting[]; isGuest?: boolean; canManageGuest?: boolean }) {
  const { locale, dir } = useI18n();
  const fa = locale === "fa";
  return <section dir={dir} className="space-y-5" aria-label={fa ? "کلیدهای API برند" : "Brand API keys"}>
    <header className="space-y-2"><h2 className="text-xl font-semibold">{fa ? "کلیدهای API برند" : "Brand API keys"} · <bdi>{brandName}</bdi></h2><p className="max-w-3xl text-sm leading-7 text-muted-foreground">{fa ? "کلید هر ارائه‌دهنده را برای همین برند ثبت کنید. کلیدها رمزگذاری می‌شوند و فقط مدیر و صاحب برند می‌توانند آن‌ها را جایگزین یا حذف کنند." : "Save each provider’s key for this brand. Keys are encrypted; only administrators and the brand owner can replace or remove them."}</p></header>
    <p className="rounded-xl border bg-muted/30 p-4 text-sm leading-7 text-muted-foreground">{fa ? "اجرای هوش مصنوعی از این تنظیمات استفاده می‌کند: برند مهمان از کلیدهای بکس‌استودیو و سایر برندها فقط از کلیدهای اختصاصی خود استفاده می‌کنند. نبودن کلید اختصاصی، اجرای همان ارائه‌دهنده را متوقف می‌کند." : "AI execution uses these settings: guest brands use Bextudio’s keys; other brands use only their own keys. If a required brand key is missing, that provider cannot run."}</p>
    <GuestBrandSetting key={brandId} brandId={brandId} isGuest={isGuest} canManage={canManageGuest} />
    <div className="grid gap-4 lg:grid-cols-2">{providers.map(provider => <ProviderKeyCard key={`${brandId}:${provider.id}`} brandId={brandId} provider={provider} />)}</div>
    {!providers.length && <DSCard className="p-6 text-muted-foreground">{fa ? "هنوز ارائه‌دهنده‌ای توسط مدیر فعال نشده است." : "No providers have been enabled by the administrator."}</DSCard>}
  </section>;
}
