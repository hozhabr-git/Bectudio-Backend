"use client";
import { useState } from "react";
import Link from "next/link";
import { Tabs } from "radix-ui";
import { ArrowRightIcon, FileQuestionIcon, PaperclipIcon, NotebookPenIcon, KeyRoundIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DSCard } from "@/components/ds/Card";
import { MarkdownContent } from "@/components/markdown/MarkdownContent";
import { BrainAttachments } from "@/features/brain-attachments/BrainAttachments";
import { useI18n } from "@/lib/i18n/locale-provider";
import type { IntakeQuestion } from "@/features/questionnaire/types";
import type { AdminBrainData, BrainBrand } from "./types";
import { BrandOwnerNotes } from "./BrandOwnerNotes";
import { BrandProviderKeys } from "@/features/provider-settings/BrandProviderKeys";
import type { BrandProviderSetting } from "@/features/provider-settings/catalog";

function Answer({ brandId, question, answer, onSaved }: { brandId: string; question: IntakeQuestion; answer: string; onSaved: (text: string) => void }) {
  const { locale } = useI18n();
  const fa = locale === "fa";
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(answer);
  const [baseline, setBaseline] = useState(answer);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  async function save(event: React.FormEvent) {
    event.preventDefault();
    setPending(true); setMessage("");
    try {
      const response = await fetch("/api/brain/answers", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ brandId, questionId: question.id, value: draft, expectedText: baseline }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || (fa ? "ذخیره انجام نشد." : "Could not save."));
      onSaved(draft.trim()); setEditing(false);
      setMessage(fa ? "پاسخ این برند ذخیره شد." : "This brand's answer was saved.");
    } catch (error) { setMessage(error instanceof Error ? error.message : (fa ? "ذخیره انجام نشد." : "Could not save.")); }
    finally { setPending(false); }
  }
  return <details className="rounded-2xl border bg-card p-4 sm:p-5" data-brain-question={question.id}>
    <summary className="cursor-pointer text-start font-medium leading-7"><span dir="auto">{question.questionText}</span><span className={`ms-3 inline-block rounded-full px-2 py-0.5 text-xs ${answer.trim() ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>{answer.trim() ? (fa ? "پاسخ داده شده" : "Answered") : (fa ? "بی‌پاسخ" : "Unanswered")}</span></summary>
    <div className="mt-4 space-y-4">
      {question.helpText && <p dir="auto" className="whitespace-pre-wrap text-sm text-muted-foreground">{question.helpText}</p>}
      {editing ? <form onSubmit={save} className="space-y-3">
        <div className="space-y-2"><label htmlFor={`answer-${question.id}`} className="text-sm">{fa ? "پاسخ برند" : "Brand answer"}</label><Textarea id={`answer-${question.id}`} dir="auto" rows={8} maxLength={20000} value={draft} onChange={event => setDraft(event.target.value)} disabled={pending} /></div>
        <div className="flex flex-wrap gap-2"><Button disabled={pending}>{pending ? (fa ? "در حال ذخیره…" : "Saving…") : (fa ? "ذخیره پاسخ" : "Save answer")}</Button><Button type="button" variant="outline" disabled={pending} onClick={() => setEditing(false)}>{fa ? "انصراف" : "Cancel"}</Button></div>
      </form> : <><div dir="auto" className="max-h-[32rem] overflow-auto break-words rounded-xl bg-muted/30 p-4"><MarkdownContent markdown={answer || (fa ? "هنوز پاسخی ثبت نشده است." : "No answer yet.")} /></div>
        <Button type="button" variant="outline" onClick={() => { setDraft(answer); setBaseline(answer); setMessage(""); setEditing(true); }}>{fa ? "ویرایش پاسخ" : "Edit answer"}</Button></>}
      {message && <p role="status" className="text-sm">{message}</p>}
    </div>
  </details>;
}

export function BrandBrainInformation({ brand, data, providers = [], isGuest = false, initialTab = "answers" }: { brand: BrainBrand; data: AdminBrainData; providers?: BrandProviderSetting[]; isGuest?: boolean; initialTab?: string }) {
  const { locale, dir, t } = useI18n();
  const fa = locale === "fa";
  const [answers, setAnswers] = useState(data.answers);
  const [sourceAnswers, setSourceAnswers] = useState(data.answers);
  if (sourceAnswers !== data.answers) {
    setSourceAnswers(data.answers);
    setAnswers(data.answers);
  }
  const [search, setSearch] = useState("");
  const [unansweredOnly, setUnansweredOnly] = useState(false);
  const [sectionId, setSectionId] = useState(data.sections[0]?.id ?? "");
  const questions = data.sections.flatMap(section => section.questions);
  const answered = questions.filter(question => answers[question.id]?.trim()).length;
  const term = search.trim().toLocaleLowerCase();
  const visible = data.sections.map(section => ({ ...section, questions: section.questions.filter(question =>
    (!unansweredOnly || !answers[question.id]?.trim()) && `${section.title} ${question.questionText} ${question.helpText ?? ""} ${answers[question.id] ?? ""}`.toLocaleLowerCase().includes(term),
  ) })).filter(section => section.questions.length);
  const activeSection = visible.find(section => section.id === sectionId)?.id ?? visible[0]?.id ?? "";
  return <main dir={dir} className="mx-auto w-full max-w-6xl space-y-6 bg-background p-4 text-foreground sm:p-6 lg:p-10">
    <Link href="/admin/brand-brain-information" className="inline-flex items-center gap-2 text-sm text-muted-foreground"><ArrowRightIcon className="size-4" />{fa ? "همه برندها" : "All brands"}</Link>
    <header className="space-y-3"><p className="text-sm text-muted-foreground">{t("admin.brandBrainInformation")}</p><h1 dir="auto" className="break-words text-3xl font-semibold">{brand.name}</h1>
      <p className="text-sm leading-7 text-muted-foreground">{fa ? "اطلاعات ثبت‌شده توسط صاحب برند؛ تغییرات شما در همین مغز برند ذخیره می‌شود." : "Information submitted by the brand owner. Your changes are saved to this same brand Brain."}</p>
      <DSCard className="flex flex-wrap items-center justify-between gap-3 p-4"><span data-brain-count={questions.length}>{questions.length} {fa ? "سؤال" : "questions"}</span><span data-brain-answered={answered}>{answered} {fa ? "پاسخ ثبت‌شده" : "answers saved"}</span><span className="rounded-full bg-primary/10 px-3 py-1 text-sm text-primary">{questions.length ? Math.round(answered / questions.length * 100) : 0}%</span></DSCard>
    </header>
    <Tabs.Root defaultValue={initialTab} dir={dir} className="space-y-6">
      <Tabs.List aria-label={fa ? "اطلاعات مغز برند" : "Brand Brain information"} className="flex flex-wrap gap-2 rounded-2xl bg-muted/50 p-2">
        {[{ key: "answers", title: fa ? "سؤال‌ها و پاسخ‌ها" : "Questions & answers", Icon: FileQuestionIcon }, { key: "attachments", title: fa ? "پیوست‌ها و دارایی‌ها" : "Attachments & assets", Icon: PaperclipIcon }, { key: "owner-notes", title: fa ? "ملاحظات صاحب برند" : "Brand Owner Notes", Icon: NotebookPenIcon }, { key: "api-keys", title: fa ? "کلیدهای API برند" : "Brand API keys", Icon: KeyRoundIcon }].map(({ key, title, Icon }) => <Tabs.Trigger key={key} value={key} className="flex min-h-11 items-center gap-2 rounded-xl px-4 py-2 text-sm data-[state=active]:bg-background data-[state=active]:font-semibold data-[state=active]:shadow-sm"><Icon className="size-4" />{title}</Tabs.Trigger>)}
      </Tabs.List>
      <Tabs.Content value="answers" className="space-y-5">
        <div className="flex flex-wrap gap-3"><Input className="min-w-0 flex-1 basis-64 rounded-xl" aria-label={fa ? "جست‌وجوی سؤال و پاسخ" : "Search questions and answers"} placeholder={fa ? "جست‌وجو در سؤال‌ها و پاسخ‌ها…" : "Search questions and answers…"} value={search} onChange={event => setSearch(event.target.value)} /><Button variant={unansweredOnly ? "default" : "outline"} aria-pressed={unansweredOnly} onClick={() => setUnansweredOnly(!unansweredOnly)}>{fa ? "فقط بی‌پاسخ‌ها" : "Unanswered only"}</Button></div>
        <Tabs.Root value={activeSection} onValueChange={setSectionId} dir={dir} className="space-y-5">
          <DSCard className="p-2">
            <Tabs.List aria-label={fa ? "بخش‌های پرسشنامه" : "Questionnaire sections"} className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
              {data.sections.map(section => {
                const matches = visible.find(item => item.id === section.id)?.questions.length ?? 0;
                return <Tabs.Trigger key={section.id} value={section.id} disabled={!matches} data-brain-section-tab={section.id} className="flex min-h-12 items-center justify-between gap-2 rounded-xl border border-transparent px-3 py-2 text-start text-sm text-muted-foreground transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-40 data-[state=active]:border-primary/20 data-[state=active]:bg-primary/10 data-[state=active]:font-semibold data-[state=active]:text-primary">
                  <span dir="auto">{section.title}</span><span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs tabular-nums">{matches}</span>
                </Tabs.Trigger>;
              })}
            </Tabs.List>
          </DSCard>
          {visible.map(section => <Tabs.Content key={section.id} value={section.id} forceMount hidden={section.id !== activeSection} className="space-y-3" data-brain-section={section.id}>
            <div className="flex flex-wrap items-center justify-between gap-2 px-1"><h2 dir="auto" className="text-xl font-semibold">{section.title}</h2><span className="text-sm text-muted-foreground">{section.questions.filter(question => answers[question.id]?.trim()).length} / {section.questions.length} {fa ? "پاسخ ثبت‌شده" : "answered"}</span></div>
            {section.questions.map(question => <Answer key={question.id} brandId={brand.id} question={question} answer={answers[question.id] ?? ""} onSaved={text => setAnswers(current => ({ ...current, [question.id]: text }))} />)}
          </Tabs.Content>)}
        </Tabs.Root>
        {!visible.length && <p className="rounded-xl border p-6 text-muted-foreground">{fa ? "سؤالی با این فیلتر پیدا نشد." : "No questions match these filters."}</p>}
      </Tabs.Content>
      <Tabs.Content value="attachments"><BrainAttachments key={brand.id} brandId={brand.id} canEdit categoryTabs /></Tabs.Content>
      <Tabs.Content value="owner-notes"><BrandOwnerNotes key={brand.id} brandId={brand.id} /></Tabs.Content>
      <Tabs.Content value="api-keys"><BrandProviderKeys key={brand.id} brandId={brand.id} brandName={brand.name} providers={providers} isGuest={isGuest} canManageGuest /></Tabs.Content>
    </Tabs.Root>
  </main>;
}
