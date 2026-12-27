"use client";

import { useRef, useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { BrandOwnerNote } from "@/features/brand-owner-note/types";
import { QuestionVoiceControl } from "@/features/questionnaire/components/QuestionVoiceControl";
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
  const { t } = useI18n();
  const [note, setNote] = useState(initialNote);
  const [savedNote, setSavedNote] = useState(initialNote);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const voiceBaseNoteRef = useRef(initialNote);

  function applyVoiceTranscript(transcript: string) {
    const spoken = transcript.trim();
    const base = voiceBaseNoteRef.current.trimEnd();
    setNote(spoken ? (base ? `${base} ${spoken}` : spoken) : base);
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
              voiceBaseNoteRef.current = note;
              setError("");
            }}
            onTranscript={applyVoiceTranscript}
            preferLiveBrowser
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending} onClick={() => void save()} type="button">
          {pending ? t("note.saving") : t("note.save")}
        </Button>
      </div>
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
