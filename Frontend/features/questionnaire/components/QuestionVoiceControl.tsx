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

type VoicePhase = "idle" | "listening" | "transcribing";

let activeStop: (() => void) | null = null;

export function QuestionVoiceControl({
  disabled = false,
  onPartialTranscript,
  onTranscript,
  onStart,
  preferLiveBrowser = false,
}: {
  disabled?: boolean;
  onPartialTranscript?: (text: string) => void;
  onTranscript: (text: string) => void;
  onStart?: () => void;
  preferLiveBrowser?: boolean;
}) {
  const { t } = useI18n();
  const [phase, setPhase] = useState<VoicePhase>("idle");
  const [error, setError] = useState("");
  const listenRef = useRef<ListenHandle | null>(null);
  const runIdRef = useRef(0);

  const stopCurrent = useCallback(() => {
    runIdRef.current += 1;
    void listenRef.current?.stop();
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
      if (activeStop === stopCurrent) activeStop = null;
      setPhase("idle");
    }
  }

  async function beginListening(runId: number) {
    try {
      const status = await readVoiceStatus();
      if (runId !== runIdRef.current) return;
      const browserSpeechReady = canUseBrowserSpeech();
      const preferBrowser =
        browserSpeechReady &&
        (preferLiveBrowser ||
          status.sttProvider === "browser" ||
          status.sttReady === false);
      listenRef.current = await startListening({
        preferBrowser,
        onPartial: onPartialTranscript,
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

  async function startVoiceAnswer() {
    onStart?.();
    activeStop?.();
    activeStop = stopCurrent;
    const runId = ++runIdRef.current;
    setError("");
    await beginListening(runId);
  }

  async function handleClick() {
    if (disabled || phase === "transcribing") return;
    if (phase === "listening") {
      await finishListening();
      return;
    }
    await startVoiceAnswer();
  }

  const label =
    phase === "listening"
      ? t("voice.stopAnswer")
      : t("questionnaire.voiceForQuestion");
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
