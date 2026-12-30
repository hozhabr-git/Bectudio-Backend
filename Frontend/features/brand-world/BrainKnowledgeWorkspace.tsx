"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { BrainAttachments } from "@/features/brain-attachments/BrainAttachments";
import Image from "next/image";
import { Brain, MessageCircle, NotebookPen, Search, Check, Layers, ArrowRight, ArrowLeft } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import type { IntakePageData } from "@/features/questionnaire/types";
import { useI18n } from "@/lib/i18n/locale-provider";
import { BrandVideoGallery } from "./BrandVideoGallery";
import type { OwnerNoteRecord } from "@/features/brand-owner-note/history-types";
import { BrainAnswerEditor } from "./BrainAnswerEditor";

export function questionLayer(order: number) { return order <= 45 ? 1 : order <= 62 ? 2 : 3; }
function answerText(value: unknown) { return value == null ? "" : Array.isArray(value) ? value.join("، ") : String(value); }
const subscribeTab = (listener: () => void) => { window.addEventListener("hashchange", listener); return () => window.removeEventListener("hashchange", listener); };
const readTab = () => ["notes", "chat", "attachments"].includes(window.location.hash.slice(1)) ? window.location.hash.slice(1) : "knowledge";

export function BrainKnowledgeWorkspace({ brandName, data, chat, ownerNote, canEdit = false }: {
  brandName: string; data: IntakePageData | null; chat: ReactNode; ownerNote: ReactNode; canEdit?: boolean;
}) {
  const { locale } = useI18n();
  const fa = locale === "fa";
  const tab = useSyncExternalStore(subscribeTab, readTab, () => "knowledge");
  const setTab = (id: string) => { window.location.hash = id; };
  const [layer, setLayer] = useState(0);
  const [section, setSection] = useState("");
  const [search, setSearch] = useState("");
  const [onlyEmpty, setOnlyEmpty] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [answers, setAnswers] = useState(data?.answers ?? {});
  const [sourceAnswers, setSourceAnswers] = useState(data?.answers);
  if (sourceAnswers !== data?.answers) {
    setSourceAnswers(data?.answers);
    setAnswers(data?.answers ?? {});
  }
  function answerApplied(record: Pick<OwnerNoteRecord, "brandId" | "status" | "matches">) {
    if (record.status !== "APPLIED" || record.brandId !== data?.session.brandId) return;
    const updated = { ...answers };
    for (const match of record.matches) updated[match.questionId] = match.after;
    setAnswers(updated);
    if (!record.matches.some(match => match.questionId === selectedId && match.after.trim())) return;
    const following = [...questions.slice(selectedIndex + 1), ...questions.slice(0, selectedIndex)];
    const next = following.find(question => !answerText(updated[question.id]).trim());
    if (next) setSelectedId(next.id);
  }
  const questions = (data?.sections ?? []).flatMap(s => s.questions.map(q => ({ ...q, sectionKey: s.key, sectionTitle: s.title, answer: answerText(answers[q.id]), layer: questionLayer(q.orderIndex) }))).sort((a, b) => a.orderIndex - b.orderIndex);
  const selected = questions.find(q => q.id === selectedId);
  const selectedIndex = questions.findIndex(q => q.id === selectedId);
  const normalize = (text: string) => text.toLowerCase().replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/\u200c/g, " ");
  const filtered = questions.filter(q => (!layer || q.layer === layer) && (!section || q.sectionKey === section) && (!onlyEmpty || !q.answer.trim()) && normalize(`${q.questionText} ${q.answer}`).includes(normalize(search.trim())));
  const layerNames = fa ? ["همهٔ لایه‌ها", "واقعیت و شواهد", "جهان و تجربهٔ برند", "خلاقیت، طراحی و اجرا"] : ["All layers", "Facts & evidence", "Brand world & experience", "Creativity, design & execution"];
  const done = questions.filter(q => q.answer.trim()).length;
  const number = (n: number) => n.toLocaleString(fa ? "fa-IR" : "en-US");
  const relatedCategory = selected?.sectionKey.toLowerCase().includes("space") ? "architecture" : selected?.sectionKey.toLowerCase().includes("experience") ? "experience" : selected?.sectionKey.toLowerCase().includes("creative") ? "characters" : selected?.sectionKey.toLowerCase().includes("film") ? "film" : null;

  return <div className="bw-page bw-brain-workspace">
    <section className="bw-brain-hero">
      <div><span className="bw-eyebrow">bextudio / BRAND BRAIN</span><h1>{fa ? `هر چه ${brandName} را، ${brandName} می‌کند` : `Everything that makes ${brandName}, ${brandName}`}</h1><p>{fa ? `${number(questions.length)} مؤلفهٔ دانش، از مخاطب و محصول تا جهان، تصویر و کلام. هر مؤلفه به پاسخ ثبت‌شدهٔ همین برند متصل است.` : `${questions.length} knowledge components, from audience and product to world, image and voice. Connected to this brand’s saved answers.`}</p><div className="bw-actions"><button className="bw-button" onClick={() => setTab("notes")}><NotebookPen size={17} />{fa ? "افزودن ملاحظات" : "Add considerations"}</button><a className="bw-button secondary" href="#attachments">{fa ? "پیوست‌های مغز برند" : "Brain attachments"}</a><span className="bw-count"><Check size={15} />{number(done)} / {number(questions.length)} {fa ? "پاسخ" : "answers"}</span></div></div>
      <Image src="/brand-design/brain.webp" alt={fa ? "مغز مرکزی برند" : "Central brand brain"} width={900} height={860} priority />
    </section>
    <div className="bw-tabs" role="group" aria-label={fa ? "بخش‌های مغز برند" : "Brand brain sections"}>
      {[{ id: "knowledge", title: fa ? "مؤلفه‌های دانش" : "Knowledge", Icon: Brain }, { id: "chat", title: fa ? "گفتگو با مغز" : "Chat", Icon: MessageCircle }, { id: "notes", title: fa ? "ملاحظات صاحب برند" : "Owner considerations", Icon: NotebookPen }, { id: "attachments", title: fa ? "پیوست‌ها" : "Attachments", Icon: Layers }].map(({ id, title, Icon }) => <button id={`brain-tab-${id}`} aria-pressed={tab === id} aria-controls={`brain-panel-${id}`} key={id} onClick={() => setTab(id)}><Icon size={17} />{title}</button>)}
    </div>
    <section id="brain-panel-knowledge" aria-labelledby="brain-tab-knowledge" hidden={tab !== "knowledge"}>
      <section className="bw-number-wall bw-paper"><div className="bw-wall-heading"><h2>{fa ? "مؤلفه‌های دانش برند" : "Brand knowledge components"}</h2><label><input type="checkbox" checked={onlyEmpty} onChange={event => setOnlyEmpty(event.target.checked)} />{fa ? "فقط مؤلفه‌های بدون پاسخ" : "Only unanswered components"}</label></div><div className="bw-cell-numbers">{questions.map(q => <button key={q.id} className={`bw-cell-number bw-tone-${q.layer} ${q.answer.trim() ? "answered" : "unanswered"} ${filtered.includes(q) ? "" : "dimmed"}`} title={q.questionText} aria-label={`${fa ? "مؤلفه" : "Component"} ${number(q.orderIndex)}: ${q.questionText}`} onClick={() => setSelectedId(q.id)}>{number(q.orderIndex)}</button>)}</div><p>{fa ? "روی هر شماره بزنید تا سؤال، پاسخ و مؤلفه‌های مرتبط را ببینید." : "Select a number to read its question, answer and related components."}</p></section>
      <div className="bw-layer-grid">{[1, 2, 3].map(n => {
        const items = questions.filter(q => q.layer === n);
        const count = items.filter(q => q.answer.trim()).length;
        const percent = items.length ? Math.round(count / items.length * 100) : 0;
        return <button className={`bw-layer-card bw-tone-${n} ${layer === n ? "selected" : ""}`} aria-pressed={layer === n} key={n} onClick={() => { setLayer(layer === n ? 0 : n); setSection(""); }}><span className="bw-eyebrow">{fa ? "لایه" : "LAYER"} {number(n)}<Layers size={18} /></span><h3>{layerNames[n]}</h3><div className="bw-layer-meta"><span>{number(count)} / {number(items.length)} {fa ? "پاسخ" : "answers"}</span><b>{number(percent)}%</b></div><div className="bw-progress"><i style={{ width: `${percent}%` }} /></div></button>;
      })}</div>
      <div className="bw-toolbar"><label className="bw-search"><Search size={18} /><input value={search} onChange={event => setSearch(event.target.value)} placeholder={fa ? "جست‌وجو در سؤال‌ها و پاسخ‌ها…" : "Search questions and answers…"} aria-label={fa ? "جستجوی دانش برند" : "Search brand knowledge"} /></label><select aria-label={fa ? "بخش پرسشنامه" : "Questionnaire section"} value={section} onChange={event => setSection(event.target.value)}><option value="">{fa ? "همهٔ بخش‌ها" : "All sections"}</option>{data?.sections.filter(s => !layer || s.questions.some(q => questionLayer(q.orderIndex) === layer)).map(s => <option key={s.key} value={s.key}>{s.title}</option>)}</select>{layer !== 0 && <button className="bw-button secondary" onClick={() => { setLayer(0); setSection(""); }}>{layerNames[0]}</button>}</div>
      {[1, 2, 3].map(n => {
        const groups = (data?.sections ?? []).map(s => ({ ...s, items: filtered.filter(q => q.sectionKey === s.key && q.layer === n) })).filter(s => s.items.length);
        if (!groups.length) return null;
        return <section className={`bw-chapter-layer bw-tone-${n}`} key={n}><div className="bw-layer-title"><span>{number(n)}</span><div><small>{fa ? "لایهٔ دانش" : "KNOWLEDGE LAYER"}</small><h2>{layerNames[n]}</h2></div></div><div className="bw-chapter-grid">{groups.map(s => <article className="bw-chapter" key={s.id}><header><Layers size={27} strokeWidth={1.2} /><h3>{s.title.replace(/^لایه[^·]*·\s*/, "")}</h3><span>{number(s.items.length)} {fa ? "مؤلفه" : "components"}</span></header><div>{s.items.map(q => <button className={`bw-chapter-cell${q.answer.trim() ? " is-answered" : ""}`} key={q.id} onClick={() => setSelectedId(q.id)}><i>{number(q.orderIndex)}</i><span><b>{q.questionText.replace(/^[\d۰-۹]+[.،\s]+/, "")}</b><small>{q.answer || (fa ? "افزودن پاسخ" : "Add an answer")}</small></span>{q.answer.trim() ? <Check size={13} aria-label={fa ? "پاسخ ثبت شده" : "Answered"} /> : <span className="bw-empty-dot" />}</button>)}</div></article>)}</div></section>;
      })}
      {!filtered.length && <div className="bw-paper bw-empty">{fa ? "موردی پیدا نشد. فیلترها یا متن جست‌وجو را تغییر دهید." : "No results. Try changing your search or filters."}</div>}
    </section>
    {tab === "attachments" && data && <section id="brain-panel-attachments" aria-labelledby="brain-tab-attachments" className="bw-paper"><BrainAttachments brandId={data.session.brandId} canEdit={canEdit} /></section>}
    <section id="brain-panel-chat" aria-labelledby="brain-tab-chat" hidden={tab !== "chat"}>{chat}</section>
    <section id="brain-panel-notes" aria-labelledby="brain-tab-notes" hidden={tab !== "notes"} className="bw-paper bw-note-panel"><span className="bw-eyebrow">OWNER’S NOTES</span><h2>{fa ? "ملاحظات صاحب برند در فرآیند" : "Brand owner considerations"}</h2><p>{fa ? "نکات تازه را بنویسید، با میکروفون بگویید یا پیوست کنید؛ سؤال‌های مرتبط خودکار شناسایی و تغییرات در تاریخچه ذخیره می‌شوند." : "Type, dictate or attach new notes. Related questions are detected automatically and changes are saved in history."}</p>{ownerNote}</section>
    <Dialog open={Boolean(selected)} onOpenChange={open => { if (!open) setSelectedId(null); }}><DialogContent className="bw-answer-sheet max-h-[92dvh] overflow-y-auto sm:max-w-6xl" dir={fa ? "rtl" : "ltr"}>
      <div className="bw-sheet-heading"><span>{selected ? number(selected.orderIndex) : ""}</span><div><DialogDescription>{selected?.sectionTitle} · {brandName}</DialogDescription><DialogTitle>{selected?.questionText}</DialogTitle></div></div>
      <div className="bw-sheet-columns"><div>{selected && data && <BrainAnswerEditor canEdit={canEdit} key={selected.id} question={selected} session={data.session} value={answers[selected.id] ?? null} onApplied={answerApplied} />}</div><nav aria-label={fa ? "مؤلفه‌های همین فصل" : "Components in this chapter"}><h3>{fa ? "در همین فصل" : "Components in this chapter"}</h3>{questions.filter(q => q.sectionKey === selected?.sectionKey).map(q => <button key={q.id} aria-current={q.id === selectedId ? "true" : undefined} onClick={() => setSelectedId(q.id)}><span>{number(q.orderIndex)}</span>{q.questionText}</button>)}</nav></div>
      <div className="bw-sheet-paging"><button disabled={selectedIndex <= 0} onClick={() => setSelectedId(questions[selectedIndex - 1]?.id ?? null)}><ArrowRight size={17} />{fa ? "مؤلفهٔ قبلی" : "Previous component"}</button><button disabled={selectedIndex >= questions.length - 1} onClick={() => setSelectedId(questions[selectedIndex + 1]?.id ?? null)}>{fa ? "مؤلفهٔ بعدی" : "Next component"}<ArrowLeft size={17} /></button></div>
      {relatedCategory && <BrandVideoGallery key={selectedId} brandName={brandName} category={relatedCategory} />}
    </DialogContent></Dialog>
  </div>;
}
