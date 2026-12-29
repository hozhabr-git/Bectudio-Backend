"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarDays, Search, ArrowUpLeft } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useI18n } from "@/lib/i18n/locale-provider";
import "./reference-world.css";

export type CalendarEntry = { id: string; title: string; date: string; time: string; type: string; lane: string; phase: string; goal: string; idea: string; copy: string; cta: string };

export function ContentCalendar({ entries }: { entries: CalendarEntry[] }) {
  const { locale } = useI18n();
  const fa = locale === "fa";
  const [lane, setLane] = useState("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<CalendarEntry | null>(null);
  const filtered = entries.filter(row => (lane === "all" || row.lane === lane) && `${row.title} ${row.type} ${row.phase}`.includes(query.trim()));
  const dates = [...new Set(filtered.map(row => row.date))];
  const dateLabel = (date: string) => new Intl.DateTimeFormat(fa ? "fa-IR" : "en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
  return <div className="bw-page nz-reference" dir={fa ? "rtl" : "ltr"}>
    <div className="nz-calendar-heading"><div><span className="bw-eyebrow">bextudio / CONTENT CALENDAR</span><h1>{fa ? "تقویم محتوایی" : "Content calendar"}</h1><p>{fa ? "برنامهٔ مرجع واردشده از فایل نظری؛ تاریخ‌ها و محتوا مطابق همان فایل هستند و به معنای انتشار خودکار نیستند." : "Reference plan imported from the Nazari archive. Dates and content follow the source; these are not automatically scheduled publications."}</p></div><Link href="/services/metaverse" className="bw-button secondary">{fa ? "متاورس" : "Metaverse"}<ArrowUpLeft size={18} /></Link></div>
    <div className="nz-calendar-tools"><div className="bw-tabs" role="group" aria-label={fa ? "نوع محتوا" : "Content type"}>{[["all", fa ? "همه" : "All"], ["post", fa ? "پست و قسمت‌ها" : "Posts & episodes"], ["story", fa ? "استوری" : "Stories"]].map(([value, label]) => <button key={value} aria-pressed={lane === value} onClick={() => setLane(value)}>{label}</button>)}</div><label className="nz-calendar-search"><Search size={17} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder={fa ? "جستجو در تقویم…" : "Search calendar…"} aria-label={fa ? "جستجو در تقویم" : "Search calendar"} /></label></div>
    <p className="nz-calendar-count">{filtered.length} {fa ? "محتوا" : "items"}</p>
    {!filtered.length ? <div className="bw-paper bw-empty">{fa ? "محتوایی برای نمایش وجود ندارد." : "No content to display."}</div> : dates.map(date => <section key={date} className="nz-calendar-day"><h2><CalendarDays size={18} />{dateLabel(date)}</h2><div className="bw-paper">{filtered.filter(row => row.date === date).map(row => <button key={row.id} className="nz-calendar-row" onClick={() => setSelected(row)}><span className={`nz-calendar-kind ${row.lane}`}><CalendarDays size={22} /></span><span className="nz-calendar-title"><strong>{row.title}</strong><small>{row.type}{row.phase ? ` · ${row.phase}` : ""}</small></span><span className="nz-calendar-badge">{fa ? "برنامه مرجع" : "Reference plan"}<small><bdi>{row.time || "—"}</bdi></small></span><ArrowUpLeft size={18} /></button>)}</div></section>)}
    <Dialog open={Boolean(selected)} onOpenChange={open => { if (!open) setSelected(null); }}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl"><DialogTitle>{selected?.title}</DialogTitle><DialogDescription>{selected ? `${dateLabel(selected.date)} · ${selected.time}` : ""}</DialogDescription>{selected && <div className="nz-calendar-detail">{[[fa ? "هدف" : "Goal", selected.goal], [fa ? "ایده" : "Idea", selected.idea], [fa ? "متن محتوا" : "Copy", selected.copy], [fa ? "دعوت به اقدام" : "Call to action", selected.cta]].filter(([, text]) => text).map(([label, text]) => <section key={label}><h3>{label}</h3><p>{text}</p></section>)}</div>}</DialogContent></Dialog>
  </div>;
}
