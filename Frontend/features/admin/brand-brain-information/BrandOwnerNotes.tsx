"use client";
import { useEffect, useState } from "react";
import { DSCard } from "@/components/ds/Card";
import { BrandOwnerNoteEditor } from "@/features/brand-owner-note/components/BrandOwnerNoteEditor";
import type { BrandOwnerNote } from "@/features/brand-owner-note/types";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n/locale-provider";

export function BrandOwnerNotes({ brandId }: { brandId: string }) {
  const { locale } = useI18n();
  const fa = locale === "fa";
  const [legacy, setLegacy] = useState<BrandOwnerNote | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    api<BrandOwnerNote>(`admin/brands/${brandId}/owner-note`).then(result => {
      if (!active) return;
      if (result.ok && result.data?.brandId === brandId) setLegacy(result.data);
      else setError(true);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [brandId]);
  return <section className="space-y-6 bg-background text-foreground" data-brand-owner-notes={brandId}>
    <header className="space-y-2"><h2 className="text-2xl font-semibold">{fa ? "ملاحظات صاحب برند" : "Brand Owner Notes"}</h2><p className="text-sm leading-7 text-muted-foreground">{fa ? "یادداشت‌ها، فایل‌ها و تاریخچهٔ دستورهای صاحب این برند را مشاهده و مدیریت کنید." : "View and manage this brand owner's notes, files, and command history."}</p></header>
    {!legacy && !error && <p role="status" className="text-sm text-muted-foreground">{fa ? "در حال دریافت یادداشت قبلی…" : "Loading the previous owner note…"}</p>}
    {error && <p role="alert" className="text-sm text-destructive">{fa ? "دریافت یادداشت قبلی انجام نشد. صفحه را تازه‌سازی کنید." : "Could not load the previous owner note. Refresh this page."}</p>}
    {legacy?.note?.trim() && <DSCard className="space-y-3 p-5" data-legacy-owner-note>
      <h3 className="font-semibold">{fa ? "یادداشت ثبت‌شدهٔ قبلی" : "Previously saved owner note"}</h3>
      {legacy.updatedAt && <p className="text-xs text-muted-foreground">{new Date(legacy.updatedAt).toLocaleString(fa ? "fa-IR" : "en")}</p>}
      <p dir="auto" className="whitespace-pre-wrap break-words text-sm leading-7">{legacy.note}</p>
    </DSCard>}
    <BrandOwnerNoteEditor key={brandId} brandId={brandId} initialNote="" canEdit />
  </section>;
}
