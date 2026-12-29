"use client";

import Link from "next/link";
import { useState } from "react";
import { Eye, EyeOff, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/locale-provider";
import { setBrandStudioVisibility } from "./actions";
import { studioVisible, type StudioVisibility } from "@/features/agents/studio-visibility";

export function BrandStudioManager({ brandId, studios, visibility }: {
  brandId: string; studios: Array<{ key: string; name: string; fa: string; kind: string }>; visibility: StudioVisibility;
}) {
  const { locale } = useI18n();
  const fa = locale === "fa";
  const [values, setValues] = useState(visibility);
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function toggle(key: string) {
    setPending(key); setError(""); setMessage("");
    const visible = !studioVisible(values, key);
    try {
      const result = await setBrandStudioVisibility({ brandId, key, visible });
      if (result.error) throw new Error(result.error);
      setValues(previous => ({ ...previous, [key]: visible }));
      setMessage(fa ? "نمایش استودیو برای این برند ذخیره شد." : "Studio visibility saved for this brand.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Save failed"); }
    finally { setPending(null); }
  }
  return <section className="space-y-5 rounded-2xl border bg-card p-5 sm:p-7" dir={fa ? "rtl" : "ltr"}>
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><h2 className="flex items-center gap-2 text-xl font-semibold"><Settings2 size={20} />{fa ? "استودیوهای قابل نمایش برند" : "Brand studios"}</h2><p className="mt-2 max-w-2xl text-sm leading-7 text-muted-foreground">{fa ? "نمایش هر استودیو و اسکیل تخصیص‌یافته را برای همین برند مدیریت کنید. معماری و شخصیت‌ها، سوشال و متاورس تنها پس از فعال‌سازی در این بخش نمایش داده می‌شوند. محدودیت‌های اعضا جداگانه اعمال می‌شوند." : "Choose which studios and assigned skills this brand can see and use. Architecture and characters, social networks, and metaverse appear only after you enable them here. Member restrictions still apply."}</p></div>
      <Button asChild variant="outline"><Link href={`/admin/skill-lines?brandId=${brandId}`}>{fa ? "مدیریت و تخصیص اسکیل‌ها" : "Manage skill assignments"}</Link></Button>
    </div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{studios.map(studio => {
      const visible = studioVisible(values, studio.key);
      return <article key={studio.key} className="flex min-w-0 items-center justify-between gap-3 rounded-xl border p-4">
        <div className="min-w-0"><h3 className="break-words text-sm font-semibold">{fa ? studio.fa : studio.name}</h3><p className="mt-1 text-xs text-muted-foreground">{studio.kind === "skill" ? (fa ? "اسکیل اختصاصی" : "Assigned skill") : (fa ? "استودیو" : "Studio")}</p></div>
        <Button type="button" variant={visible ? "secondary" : "outline"} className="shrink-0 gap-2" disabled={pending !== null} aria-pressed={visible} aria-label={`${fa ? "نمایش" : "Visibility"}: ${fa ? studio.fa : studio.name}`} onClick={() => void toggle(studio.key)}>{visible ? <Eye size={16} /> : <EyeOff size={16} />}{pending === studio.key ? (fa ? "ذخیره…" : "Saving…") : visible ? (fa ? "نمایان" : "Visible") : (fa ? "پنهان" : "Hidden")}</Button>
      </article>;
    })}</div>
    {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </section>;
}
