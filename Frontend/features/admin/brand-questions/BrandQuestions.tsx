"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/lib/i18n/locale-provider";
import { updateBrandQuestion } from "./actions";
import type { BrandQuestion, BrandQuestionSection } from "./queries";

function Question({ question }: { question: BrandQuestion }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState(updateBrandQuestion, { status: "idle" as const });
  return <details className="rounded-xl border border-border bg-card p-4" data-brand-question={question.id}>
    <summary className="cursor-pointer font-medium" dir="auto">{question.question_text}</summary>
    <form action={action} className="mt-4 space-y-3">
      <input type="hidden" name="id" value={question.id} />
      <label className="block space-y-2">
        <span className="text-sm">{t("brandQuestions.question")}</span>
        <Textarea name="question_text" defaultValue={question.question_text} required maxLength={5000} dir="auto" />
      </label>
      <label className="block space-y-2">
        <span className="text-sm">{t("brandQuestions.help")}</span>
        <Textarea name="help_text" defaultValue={question.help_text ?? ""} maxLength={20000} dir="auto" rows={4} />
      </label>
      <Button type="submit" disabled={pending}>{t("brandQuestions.save")}</Button>
      {state.status !== "idle" && <p role="status" className="text-sm">{t(state.status === "saved" ? "brandQuestions.saved" : "brandQuestions.error")}</p>}
    </form>
  </details>;
}

export function BrandQuestions({ sections }: { sections: BrandQuestionSection[] }) {
  const { t } = useI18n();
  const [search, setSearch] = useState("");
  const count = sections.reduce((total, section) => total + section.questions.length, 0);
  const term = search.trim().toLocaleLowerCase();
  const visible = sections.map(section => ({ ...section, questions: section.questions.filter(question =>
    `${section.title} ${question.question_text} ${question.help_text ?? ""}`.toLocaleLowerCase().includes(term),
  ) })).filter(section => section.questions.length);
  return <main className="mx-auto max-w-5xl space-y-6 p-6 lg:p-10">
    <header className="space-y-3">
      <h1 className="text-3xl font-semibold">{t("admin.brandQuestions")}</h1>
      <p className="text-muted-foreground">{t("brandQuestions.description")}</p>
      <p className="font-medium" data-question-count={count}>{count} {t("brandQuestions.count")}</p>
      <Input aria-label={t("brandQuestions.search")} placeholder={t("brandQuestions.search")} value={search} onChange={event => setSearch(event.target.value)} />
    </header>
    {visible.map(section => <section key={section.id} className="space-y-3">
      <h2 className="text-xl font-semibold" dir="auto">{section.title} <span className="text-sm text-muted-foreground">({section.questions.length})</span></h2>
      {section.questions.map(question => <Question key={question.id} question={question} />)}
    </section>)}
    {!visible.length && <p>{t("brandQuestions.empty")}</p>}
  </main>;
}
