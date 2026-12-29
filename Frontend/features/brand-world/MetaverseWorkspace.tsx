"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { CalendarDays, Film, MapPin, ArrowUpLeft } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useI18n } from "@/lib/i18n/locale-provider";
import { brandMediaUrl } from "./catalog";
import { BrandVideoGallery } from "./BrandVideoGallery";
import "./reference-world.css";

export type WorldDestination = { id: string; title: string; description: string; episode: number };

export function MetaverseWorkspace({ brandName, destinations }: { brandName: string; destinations: WorldDestination[] }) {
  const { locale } = useI18n();
  const fa = locale === "fa";
  const [view, setView] = useState<"places" | "films">("places");
  const [selected, setSelected] = useState<WorldDestination | null>(null);
  if (!destinations.length) return <div className="bw-page"><h1>{fa ? "متاورس" : "Metaverse"}</h1><p className="bw-paper bw-empty">{fa ? "هنوز محتوای متاورس برای این برند ثبت نشده است." : "No metaverse content has been added for this brand."}</p></div>;
  return <div className="bw-page nz-reference" dir={fa ? "rtl" : "ltr"}>
    <section className="nz-world-hero">
      <div><span className="bw-eyebrow">bextudio / NAZARI WORLD</span><h1>{fa ? "متاورس شهر نظری" : "Nazari city metaverse"}</h1><p>{fa ? "یک شهر، پنج حس؛ از برج ساعت تا میز کشف. مقصدها، روایت‌ها و فیلم‌های شهر نظری را مرور کنید." : "One city, five senses. Explore the destinations, stories and films of Nazari city."}</p><div className="bw-actions"><button className="bw-button" onClick={() => setView("films")}><Film size={18} />{fa ? "تماشای فیلم‌های شهر" : "Watch city films"}</button><Link className="bw-button secondary" href="/services/content-calendar"><CalendarDays size={18} />{fa ? "تقویم محتوایی" : "Content calendar"}</Link></div></div>
      <div className="nz-world-cover"><Image src={brandMediaUrl("world-square")} alt={fa ? "برج ساعت شهر نظری" : "Nazari clock square"} fill sizes="(max-width: 760px) 100vw, 45vw" unoptimized priority /></div>
    </section>
    <div className="bw-tabs" role="group" aria-label={fa ? "بخش‌های متاورس" : "Metaverse sections"}><button aria-pressed={view === "places"} onClick={() => setView("places")}><MapPin size={18} />{fa ? "مقصدهای شهر" : "City destinations"} · {destinations.length}</button><button aria-pressed={view === "films"} onClick={() => setView("films")}><Film size={18} />{fa ? "فیلم‌ها و روایت‌ها" : "Films & stories"}</button></div>
    {view === "places" ? <><div className="bw-section-heading"><div><h2>{fa ? "کجای شهر برویم؟" : "Where shall we go?"}</h2><p>{fa ? "تصاویر و شرح مقصدها از فایل مرجع شهر نظری؛ هر کارت را برای دیدن جزئیات باز کنید." : "Destination images and descriptions from the Nazari reference archive. Open a card for details."}</p></div></div><div className="bw-gallery">{destinations.map((place, i) => <button key={place.id} className="bw-media-card" onClick={() => setSelected(place)}><div className="bw-media-image"><Image src={brandMediaUrl(place.id)} alt={place.title} fill sizes="(max-width: 640px) 90vw, 30vw" unoptimized /></div><div className="nz-place-copy"><small>{String(i + 1).padStart(2, "0")} / NAZARI</small><h3>{place.title}<ArrowUpLeft size={17} /></h3><p>{place.description}</p></div></button>)}</div></> : <BrandVideoGallery brandName={brandName} category="metaverse" />}
    <Dialog open={Boolean(selected)} onOpenChange={open => { if (!open) setSelected(null); }}><DialogContent className="max-h-[94dvh] overflow-y-auto sm:max-w-4xl"><DialogTitle>{selected?.title}</DialogTitle><DialogDescription>{selected?.description}</DialogDescription>{selected && <Image src={brandMediaUrl(selected.id)} alt={selected.title} width={1400} height={900} unoptimized className="max-h-[65dvh] w-full rounded-xl object-contain" />}<p className="text-sm text-muted-foreground">{fa ? "مرجع تصویری مقصد · آرشیو شهر نظری، نسخه ۱۸" : "Destination visual reference · Nazari city archive, V18"}</p></DialogContent></Dialog>
  </div>;
}
