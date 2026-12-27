"use client";

import { useEffect, useRef, useState } from "react";
import { MicIcon, SquareIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { localizeQuestion } from "@/features/questionnaire/question-copy";
import type { IntakeQuestion } from "@/features/questionnaire/types";
import {
  canUseBrowserSpeech,
  readVoiceStatus,
  speakQuestion,
  startListening,
  type ListenHandle,
  type SpeakHandle,
} from "@/features/questionnaire/voice/client";
import { useI18n } from "@/lib/i18n/locale-provider";
import { cn } from "@/lib/utils";

type VoicePhase = "idle" | "speaking" | "listening" | "transcribing";

let activeStop: (() => void) | null = null;

function spokenPrompt(question: IntakeQuestion) {
  return question.helpText
    ? `${question.questionText}. ${question.helpText}`
    : question.questionText;
}

export function QuestionVoiceControl({
  question,
  disabled = false,
  onTranscript,
  onStart,
}: {
  question: IntakeQuestion;
  disabled?: boolean;
  onTranscript: (text: string) => void;
  onStart?: () => void;
}) {
  const { locale, t } = useI18n();
  question = localizeQuestion(question, locale);
  const [phase, setPhase] = useState<VoicePhase>("idle");
  const [error, setError] = useState("");
  const speakRef = useRef<SpeakHandle | null>(null);
  const listenRef = useRef<ListenHandle | null>(null);
  const runIdRef = useRef(0);
  const stopRef = useRef<() => void>(() => undefined);
  const ownedStopRef = useRef<(() => void) | null>(null);

  stopRef.current = () => {
    runIdRef.current += 1;
    speakRef.current?.stop();
    speakRef.current = null;
    void listenRef.current?.stop();
    listenRef.current = null;
    setPhase("idle");
  };

  useEffect(() => {
    return () => {
      if (activeStop === ownedStopRef.current) activeStop = null;
      stopRef.current();
    };
  }, []);

  async function finishListening() {
    const handle = listenRef.current;
    listenRef.current = null;
    if (!handle) {
      setPhase("idle");
      return;
    }
    setPhase("transcribing");
    try {
      const spoken = await handle.stop();
      if (spoken) onTranscript(spoken);
      setError("");
    } catch (caught) {
      setError(
        caught instanceof Error && caught.message
          ? caught.message
          : t("voice.transcribeFailed"),
      );
    } finally {
      if (activeStop === ownedStopRef.current) activeStop = null;
      setPhase("idle");
    }
  }

  async function beginListening(runId: number) {
    try {
      const status = await readVoiceStatus();
      if (runId !== runIdRef.current) return;
      const preferBrowser =
        status.sttProvider === "browser" || status.sttReady === false;
      listenRef.current = await startListening({
        preferBrowser: preferBrowser && canUseBrowserSpeech(),
      });
      if (runId !== runIdRef.current) {
        void listenRef.current.stop();
        listenRef.current = null;
        return;
      }
      setPhase("listening");
    } catch {
      setPhase("idle");
      setError(t("voice.micNeeded"));
    }
  }

  async function startVoice() {
    onStart?.();
    activeStop?.();
    ownedStopRef.current = () => stopRef.current();
    activeStop = ownedStopRef.current;
    const runId = ++runIdRef.current;
    setError("");
    setPhase("speaking");
    const handle = await speakQuestion(spokenPrompt(question));
    if (runId !== runIdRef.current) {
      handle.stop();
      return;
    }
    speakRef.current = handle;
    await handle.finished;
    if (runId !== runIdRef.current || speakRef.current !== handle) return;
    speakRef.current = null;
    await beginListening(runId);
  }

  async function handleClick() {
    if (disabled || phase === "transcribing") return;
    if (phase === "listening") {
      await finishListening();
      return;
    }
    if (phase === "speaking") {
      speakRef.current?.stop();
      speakRef.current = null;
      await beginListening(runIdRef.current);
      return;
    }
    await startVoice();
  }

  const label =
    phase === "listening" || phase === "speaking"
      ? t("voice.stopAnswer")
      : t("questionnaire.voiceForQuestion");
  const statusLabel =
    phase === "speaking"
      ? t("voice.asking")
      : phase === "listening"
        ? t("voice.listening")
        : phase === "transcribing"
          ? t("voice.transcribing")
          : "";

  return (
    <div className="flex min-w-0 items-center gap-2">
      <Button
        aria-label={label}
        aria-pressed={phase === "listening" || phase === "speaking"}
        className={cn(
          "size-9 shrink-0 rounded-full",
          (phase === "listening" || phase === "speaking") &&
            "border-destructive text-destructive hover:border-destructive hover:text-destructive",
        )}
        disabled={disabled || phase === "transcribing"}
        onClick={() => void handleClick()}
        onMouseDown={(event) => {
          event.preventDefault();
        }}
        size="icon"
        title={label}
        type="button"
        variant="outline"
      >
        {phase === "listening" || phase === "speaking" ? (
          <SquareIcon className="size-3.5" />
        ) : (
          <MicIcon className="size-3.5" />
        )}
      </Button>
      {statusLabel ? (
        <span className="truncate text-xs text-[var(--bv-ink-3)]">{statusLabel}</span>
      ) : null}
      {error ? (
        <span className="truncate text-xs text-destructive">{error}</span>
      ) : null}
    </div>
  );
}
