"use client";

import { useEffect, useRef, useState } from "react";
import { MicIcon, SquareIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { BrandOwnerNote } from "@/features/brand-owner-note/types";
import { api } from "@/lib/api";
import { localeSpeechTag } from "@/lib/i18n/config";
import { useI18n } from "@/lib/i18n/locale-provider";

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
};

function speechRecognitionCtor() {
  if (typeof window === "undefined") return null;
  const speechWindow = window as Window & {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition ?? null;
}

export function BrandOwnerNoteEditor({
  brandId,
  initialNote,
  canEdit,
}: {
  brandId: string;
  initialNote: string;
  canEdit: boolean;
}) {
  const { locale, t } = useI18n();
  const [note, setNote] = useState(initialNote);
  const [savedNote, setSavedNote] = useState(initialNote);
  const [listening, setListening] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    return () => recognitionRef.current?.stop();
  }, []);

  function appendTranscript(transcript: string) {
    const spoken = transcript.trim();
    if (!spoken) return;
    setNote((current) => (current.trim() ? `${current.trim()} ${spoken}` : spoken));
  }

  function stopListening() {
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setListening(false);
  }

  function startListening() {
    const Ctor = speechRecognitionCtor();
    if (!Ctor) {
      setError(t("note.voiceUnavailable"));
      return;
    }
    setError("");
    const recognition = new Ctor();
    recognition.lang = localeSpeechTag(locale);
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      let finalText = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result.isFinal) finalText += `${result[0].transcript} `;
      }
      if (finalText) appendTranscript(finalText);
    };
    recognition.onerror = () => {
      setError(t("note.voiceStopped"));
      setListening(false);
    };
    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
    };
    recognitionRef.current = recognition;
    recognition.start();
    setListening(true);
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
          id="brand-owner-note"
          maxLength={8000}
          onChange={(event) => setNote(event.target.value)}
          placeholder={t("note.placeholder")}
          rows={8}
          value={note}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending} onClick={() => void save()} type="button">
          {pending ? t("note.saving") : t("note.save")}
        </Button>
        <Button
          onClick={() => (listening ? stopListening() : startListening())}
          type="button"
          variant={listening ? "destructive" : "outline"}
        >
          {listening ? <SquareIcon /> : <MicIcon />}
          {listening ? t("note.stopVoice") : t("note.dictate")}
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
