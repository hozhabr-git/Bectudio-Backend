"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MicIcon, SquareIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  canUseBrowserSpeech,
  readVoiceStatus,
  startListening,
  type ListenHandle,
} from "@/features/questionnaire/voice/client";
import { useI18n } from "@/lib/i18n/locale-provider";
import { cn } from "@/lib/utils";

type VoicePhase = "idle" | "starting" | "listening" | "transcribing";

let activeStop: (() => void) | null = null;

export function QuestionVoiceControl({
  disabled = false,
  startLabel,
  onPartialTranscript,
  onTranscript,
  onStart,
  onActiveChange,
  onTranscribingChange,
  useLiveNoteTranscript,
}: {
  disabled?: boolean;
  startLabel?: string;
  onPartialTranscript?: (text: string) => void;
  onTranscript: (text: string) => void;
  onStart?: () => void;
  onTranscribingChange?: (active: boolean) => void;
  useLiveNoteTranscript?: boolean;
  preferLiveBrowser?: boolean;
  onActiveChange?: (active: boolean) => void;
}) {
  const { t } = useI18n();
  const [phase, setPhase] = useState<VoicePhase>("idle");
  const [error, setError] = useState("");
  const listenRef = useRef<ListenHandle | null>(null);
  const runIdRef = useRef(0);

  useEffect(() => {
    onActiveChange?.(phase !== "idle");
    onTranscribingChange?.(phase === "transcribing");
  }, [phase, onActiveChange, onTranscribingChange]);

  const stopCurrent = useCallback(() => {
    runIdRef.current += 1;
    const handle = listenRef.current;
    if (handle?.cancel) handle.cancel();
    else void handle?.stop().catch(() => undefined);
    listenRef.current = null;
    setPhase("idle");
  }, []);

  useEffect(() => {
    return () => {
      if (activeStop === stopCurrent) activeStop = null;
      stopCurrent();
    };
  }, [stopCurrent]);

  async function finishListening() {
    const handle = listenRef.current;
    listenRef.current = null;
    if (!handle) {
      setPhase("idle");
      return;
    }
    setPhase("transcribing");
    setError("");
    const runId = runIdRef.current;
    try {
      const spoken = await handle.stop();
      if (runId !== runIdRef.current) return;
      if (spoken) onTranscript(spoken);
      else setError(t("voice.transcribeFailed"));
    } catch (caught) {
      if (runId !== runIdRef.current) return;
      setError(
        caught instanceof Error && caught.message
          ? caught.message
          : t("voice.transcribeFailed"),
      );
    } finally {
      if (runId === runIdRef.current) {
        if (activeStop === stopCurrent) activeStop = null;
        setPhase("idle");
      }
    }
  }

  async function beginListening(runId: number) {
    try {
      const status = await readVoiceStatus();
      if (runId !== runIdRef.current) return;
      const browserSpeechReady = canUseBrowserSpeech();
      const preferBrowser =
        browserSpeechReady &&
        (status.sttProvider === "browser" ||
          status.sttReady === false);
      const handle = await startListening({
        preferBrowser,
        useLiveNoteTranscript,
        onPartial: (text) => {
          if (runId === runIdRef.current) { setError(""); onPartialTranscript?.(text); }
        },
        onError: (message) => { if (runId === runIdRef.current) setError(message); },
      });
      if (runId !== runIdRef.current) {
        if (handle.cancel) handle.cancel();
        else void handle.stop().catch(() => undefined);
        return;
      }
      listenRef.current = handle;
      setPhase("listening");
    } catch {
      if (runId !== runIdRef.current) return;
      setPhase("idle");
      setError(t("voice.micNeeded"));
    }
  }

  async function startVoiceAnswer() {
    onStart?.();
    activeStop?.();
    activeStop = stopCurrent;
    const runId = ++runIdRef.current;
    setError("");
    setPhase("starting");
    await beginListening(runId);
  }

  async function handleClick() {
    if (disabled || phase === "transcribing" || phase === "starting") return;
    if (phase === "listening") {
      await finishListening();
      return;
    }
    await startVoiceAnswer();
  }

  const label =
    phase === "listening"
      ? t("voice.stopAnswer")
      : (startLabel ?? t("questionnaire.voiceForQuestion"));
  const statusLabel =
    phase === "listening"
      ? t("voice.listening")
      : phase === "transcribing"
        ? t("voice.transcribing")
        : "";

  return (
    <div className="flex min-w-0 flex-col items-center gap-1.5">
      <Button
        aria-label={label}
        aria-pressed={phase === "listening"}
        className={cn(
          "size-12 shrink-0 rounded-full border-[color:var(--bv-brand-tint-32)] bg-[var(--bv-accent-tint)] text-[var(--bv-accent)] shadow-sm transition-all hover:scale-105 hover:bg-[var(--bv-brand-tint-16)] hover:text-[var(--bv-accent)]",
          phase === "listening" &&
            "animate-pulse border-destructive/40 bg-destructive/10 text-destructive hover:border-destructive hover:bg-destructive/15 hover:text-destructive",
        )}
        disabled={disabled || phase === "transcribing" || phase === "starting"}
        onClick={() => void handleClick()}
        onMouseDown={(event) => {
          event.preventDefault();
        }}
        size="icon"
        title={label}
        type="button"
        variant="outline"
      >
        {phase === "listening" ? (
          <SquareIcon className="size-4" />
        ) : (
          <MicIcon className="size-5" />
        )}
      </Button>
      {statusLabel ? (
        <span className="max-w-full text-center text-xs text-[var(--bv-ink-3)]">
          {statusLabel}
        </span>
      ) : null}
      {error ? (
        <span className="max-w-full text-center text-xs text-destructive">
          {error}
        </span>
      ) : null}
    </div>
  );
}
