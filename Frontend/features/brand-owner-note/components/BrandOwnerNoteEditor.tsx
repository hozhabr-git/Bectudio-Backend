"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { BrandOwnerNote } from "@/features/brand-owner-note/types";
import type { IntakePageData } from "@/features/questionnaire/types";
import { QuestionVoiceControl } from "@/features/questionnaire/components/QuestionVoiceControl";
import { canUseBrowserSpeech } from "@/features/questionnaire/voice/client";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n/locale-provider";

export function BrandOwnerNoteEditor({
  brandId,
  initialNote,
  canEdit,
}: {
  brandId: string;
  initialNote: string;
  canEdit: boolean;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const fa = locale === "fa";
  const [questionnaire, setQuestionnaire] = useState<IntakePageData | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [recording, setRecording] = useState(false);
  const [liveSupported, setLiveSupported] = useState(true);
  const [note, setNote] = useState(initialNote);
  const [savedNote, setSavedNote] = useState(initialNote);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const voiceBaseNoteRef = useRef(initialNote);

  function applyVoiceTranscript(transcript: string) {
    const spoken = transcript.trim();
    const base = voiceBaseNoteRef.current.trimEnd();
    setNote((spoken ? (base ? `${base} ${spoken}` : spoken) : base).slice(0, 8000));
  }

  async function loadQuestions() {
    setPending(true);
    setError("");
    const result = await api<IntakePageData>(`brands/${brandId}/intake/page`);
    setPending(false);
    if (!result.ok) { setError(result.message || t("note.saveFailed")); return; }
    setQuestionnaire(result.data);
  }

  async function appendToQuestions() {
    setPending(true);
    setError("");
    setMessage("");
    const result = await api(`brands/${brandId}/intake/append-note`, {
      method: "POST",
      body: JSON.stringify({ questionIds: selected, note }),
    });
    setPending(false);
    if (!result.ok) { setError(result.message || t("note.saveFailed")); return; }
    setSelected([]);
    setQuestionnaire(null);
    setMessage(fa ? "نکات به پاسخ‌های انتخاب‌شده اضافه شد؛ پاسخ‌های قبلی حفظ شدند." : "Notes appended to the selected answers. Existing answers were preserved.");
    router.refresh();
  }

  async function save() {
    setPending(true);
    setError("");
    setMessage("");
    const result = await api<BrandOwnerNote>(`brands/${brandId}/owner-note`, {
      method: "PATCH",
      headers: { "X-Brand-Id": brandId },
      body: JSON.stringify({ note }),
    });
    setPending(false);
    if (!result.ok) {
      setError(result.message || t("note.saveFailed"));
      return;
    }
    const next = result.data?.note ?? "";
    setNote(next);
    setSavedNote(next);
    setMessage(t("note.saved"));
  }

  if (!canEdit) {
    return (
      <div className="rounded-xl border border-border bg-background px-4 py-4">
        {savedNote.trim() ? (
          <p className="whitespace-pre-wrap text-sm leading-6">{savedNote}</p>
        ) : (
          <p className="text-sm text-muted-foreground">{t("note.empty")}</p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="brand-owner-note">{t("note.title")}</Label>
        <Textarea
          className="text-start"
          dir={fa ? "rtl" : "ltr"}
          readOnly={pending || recording}
          id="brand-owner-note"
          maxLength={8000}
          onChange={(event) => setNote(event.target.value)}
          placeholder={t("note.placeholder")}
          rows={8}
          value={note}
        />
        <div className="flex justify-center pt-2">
          <QuestionVoiceControl
            disabled={pending}
            onPartialTranscript={applyVoiceTranscript}
            onStart={() => {
              setLiveSupported(canUseBrowserSpeech());
              voiceBaseNoteRef.current = note;
              setError("");
            }}
            onTranscript={applyVoiceTranscript}
            onActiveChange={setRecording}
            preferLiveBrowser
          />
        </div>
        {!liveSupported && <p className="text-center text-xs text-muted-foreground">{fa ? "تشخیص گفتار مرورگر در دسترس نیست؛ با سرویس فعال، متن حین ضبط با چند ثانیه تأخیر به‌روزرسانی می‌شود." : "Browser recognition is unavailable; with an active transcription service, text updates during recording with a short delay."}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending || recording} onClick={() => void save()} type="button">
          {pending ? t("note.saving") : t("note.save")}
        </Button>
        <Button variant="outline" disabled={pending || recording || !note.trim()} onClick={() => void loadQuestions()} type="button">
          {fa ? "افزودن نکات به سؤال‌های مرتبط" : "Add notes to related questions"}
        </Button>
      </div>
      {questionnaire && (
        <div className="space-y-3 rounded-xl border p-4">
          <p className="text-sm">{fa ? "سؤال‌های مرتبط را انتخاب کنید. متن داخل باکس به انتهای پاسخ آن‌ها اضافه می‌شود." : "Choose related questions. The text in the box will be appended to their answers."}</p>
          {questionnaire.session.status !== "DRAFT" ? <p role="alert">{fa ? "این پرسشنامه ثبت نهایی شده است؛ ملاحظات را جداگانه ذخیره کنید." : "This questionnaire is locked. Save the notes separately."}</p> : <>
            <input aria-label={fa ? "جستجوی سؤال" : "Search questions"} className="w-full rounded-md border bg-background p-2" value={search} onChange={event => setSearch(event.target.value)} placeholder={fa ? "جستجوی سؤال…" : "Search questions…"} />
            <div className="max-h-80 space-y-3 overflow-y-auto">
              {questionnaire.sections.flatMap(section => section.questions.map(question => ({ ...question, sectionTitle: section.title }))).filter(question => `${question.questionText} ${question.sectionTitle}`.includes(search)).map(question => (
                <label key={question.id} className="flex items-start gap-3 rounded-md border p-3 text-sm">
                  <input type="checkbox" disabled={pending || recording} checked={selected.includes(question.id)} onChange={event => setSelected(ids => event.target.checked ? [...ids, question.id] : ids.filter(id => id !== question.id))} />
                  <span><span className="block text-xs text-muted-foreground">{question.sectionTitle}</span>{question.questionText}
                    {selected.includes(question.id) && <span className="mt-2 block whitespace-pre-wrap text-muted-foreground">{String(questionnaire.answers[question.id] ?? "")}{"\n\n"}{note}</span>}
                  </span>
                </label>
              ))}
            </div>
            <Button disabled={pending || recording || !selected.length || !note.trim()} onClick={() => void appendToQuestions()} type="button">{fa ? `تأیید افزودن به ${selected.length} سؤال` : `Confirm adding to ${selected.length} questions`}</Button>
          </>}
        </div>
      )}
      {message ? (
        <Alert>
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      ) : null}
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
