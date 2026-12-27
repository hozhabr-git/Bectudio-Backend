"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  MicIcon,
  PauseIcon,
  PlayIcon,
  SkipForwardIcon,
  SquareIcon,
  Volume2Icon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  isIntakeAnswerComplete,
  resolveQuestionInputKind,
} from "@/features/questionnaire/schemas";
import type {
  IntakeAnswerMap,
  IntakeAnswerValue,
  IntakeQuestion,
} from "@/features/questionnaire/types";
import {
  canUseBrowserSpeech,
  readVoiceStatus,
  speakQuestion,
  startListening,
  type ListenHandle,
  type SpeakHandle,
  type VoiceProviderStatus,
} from "@/features/questionnaire/voice/client";
import { localizeQuestion } from "@/features/questionnaire/question-copy";
import { useI18n } from "@/lib/i18n/locale-provider";
import { cn } from "@/lib/utils";

type InterviewPhase =
  | "idle"
  | "speaking"
  | "listening"
  | "paused"
  | "transcribing"
  | "ready";

function answerText(value: IntakeAnswerValue, yes: string, no: string) {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? yes : no;
  if (Array.isArray(value)) return value.join(", ");
  return "";
}

function spokenPrompt(question: IntakeQuestion) {
  return question.helpText
    ? `${question.questionText}. ${question.helpText}`
    : question.questionText;
}

export function VoiceInterview({
  questions: incomingQuestions,
  answers,
  sectionTitle,
  onAnswer,
  onMarkDone,
  onExit,
  onFinished,
}: {
  questions: IntakeQuestion[];
  answers: IntakeAnswerMap;
  sectionTitle: string;
  onAnswer: (questionId: string, value: IntakeAnswerValue) => void;
  onMarkDone: (questionId: string, value: IntakeAnswerValue) => void;
  onExit: () => void;
  onFinished: () => void;
}) {
  const { locale, t } = useI18n();
  const questions = incomingQuestions.map((question) =>
    localizeQuestion(question, locale),
  );
  const firstOpenIndex = useMemo(() => {
    const index = questions.findIndex(
      (question) => !isIntakeAnswerComplete(answers[question.id] ?? null),
    );
    return index >= 0 ? index : 0;
  }, [answers, questions]);

  const [index, setIndex] = useState(firstOpenIndex);
  const [draft, setDraft] = useState(() =>
    answerText(
      answers[questions[firstOpenIndex]?.id] ?? null,
      t("questionnaire.yes"),
      t("questionnaire.no"),
    ),
  );
  const [phase, setPhase] = useState<InterviewPhase>("idle");
  const [pausedFrom, setPausedFrom] = useState<InterviewPhase>("speaking");
  const [error, setError] = useState("");
  const [status, setStatus] = useState<VoiceProviderStatus | null>(null);
  const speakRef = useRef<SpeakHandle | null>(null);
  const listenRef = useRef<ListenHandle | null>(null);
  const phaseRef = useRef<InterviewPhase>("idle");
  const statusRef = useRef<VoiceProviderStatus | null>(null);
  const askIdRef = useRef(0);
  const question = questions[index] ?? null;
  const kind = question ? resolveQuestionInputKind(question.inputType) : "textarea";
  const isTextKind =
    kind === "text" || kind === "textarea" || kind === "url" || kind === "number";

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    return () => {
      speakRef.current?.stop();
      void listenRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (!question) return;
    let cancelled = false;
    setDraft(
      answerText(
        answers[question.id] ?? null,
        t("questionnaire.yes"),
        t("questionnaire.no"),
      ),
    );
    setError("");

    void (async () => {
      const nextStatus = statusRef.current ?? (await readVoiceStatus());
      if (cancelled) return;
      statusRef.current = nextStatus;
      setStatus(nextStatus);
      await askCurrentQuestion(question);
    })();

    return () => {
      cancelled = true;
      askIdRef.current += 1;
      speakRef.current?.stop();
    };
    // Ask whenever the active question changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question?.id]);

  async function stopListening() {
    const handle = listenRef.current;
    listenRef.current = null;
    if (!handle) return "";
    setPhase("transcribing");
    try {
      return await handle.stop();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : t("voice.transcribeFailed"),
      );
      return "";
    }
  }

  async function beginListening() {
    if (!question || !isTextKind) {
      setPhase("ready");
      return;
    }
    try {
      const currentStatus = statusRef.current ?? status;
      const preferBrowser =
        currentStatus?.sttProvider === "browser" || currentStatus?.sttReady === false;
      listenRef.current = await startListening({
        preferBrowser: preferBrowser && canUseBrowserSpeech(),
        onPartial: (text) => {
          if (text) setDraft(text);
        },
      });
      setPhase("listening");
    } catch {
      setPhase("ready");
      setError(t("voice.micNeeded"));
    }
  }

  async function askCurrentQuestion(current: IntakeQuestion) {
    const askId = ++askIdRef.current;
    speakRef.current?.stop();
    if (listenRef.current) {
      await stopListening();
    }
    if (askId !== askIdRef.current) return;
    setPhase("speaking");
    const handle = await speakQuestion(spokenPrompt(current));
    if (askId !== askIdRef.current) {
      handle.stop();
      return;
    }
    speakRef.current = handle;
    await handle.finished;
    if (askId !== askIdRef.current || speakRef.current !== handle) return;
    speakRef.current = null;
    if (phaseRef.current === "paused") return;
    await beginListening();
  }

  async function pauseInterview() {
    if (phase === "speaking") {
      speakRef.current?.pause();
      setPausedFrom("speaking");
      setPhase("paused");
      return;
    }
    if (phase === "listening") {
      listenRef.current?.pause();
      setPausedFrom("listening");
      setPhase("paused");
    }
  }

  async function resumeInterview() {
    if (pausedFrom === "speaking") {
      speakRef.current?.resume();
      setPhase("speaking");
      return;
    }
    if (pausedFrom === "listening") {
      listenRef.current?.resume();
      setPhase("listening");
    }
  }

  async function toggleMic() {
    if (phase === "listening") {
      const spoken = await stopListening();
      if (spoken) {
        setDraft((current) => (current.trim() ? `${current.trim()} ${spoken}` : spoken));
      }
      setPhase("ready");
      return;
    }
    speakRef.current?.stop();
    await beginListening();
  }

  async function goNext() {
    if (!question) return;
    if (phase === "listening") {
      const spoken = await stopListening();
      if (spoken) {
        setDraft((current) => (current.trim() ? current : spoken));
      }
    } else {
      askIdRef.current += 1;
      speakRef.current?.stop();
      speakRef.current = null;
    }

    const value = draft.trim();
    if (question.isRequired && !value) {
      setError(t("questionnaire.needsAnswer"));
      return;
    }
    if (value) {
      onAnswer(question.id, value);
      onMarkDone(question.id, value);
    }

    if (index >= questions.length - 1) {
      onFinished();
      return;
    }

    setIndex((current) => current + 1);
  }

  async function replayQuestion() {
    if (!question) return;
    await askCurrentQuestion(question);
  }

  if (!question) {
    return (
      <div className="rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">
        {t("voice.noQuestions")}
      </div>
    );
  }

  const phaseLabel =
    phase === "speaking"
      ? t("voice.asking")
      : phase === "listening"
        ? t("voice.listening")
        : phase === "paused"
          ? t("voice.paused")
          : phase === "transcribing"
            ? t("voice.transcribing")
            : t("voice.typeOrSpeak");

  return (
    <div className="rounded-xl border border-border bg-card p-6 shadow-xs">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-[var(--bv-ink-3)]">
            {t("voice.title", { section: sectionTitle })}
          </p>
          <h2 className="mt-1.5 text-xl font-semibold tracking-[-0.02em]">
            {t("voice.questionOf", { index: index + 1, total: questions.length })}
          </h2>
        </div>
        <Button onClick={onExit} type="button" variant="outline">
          {t("voice.backToForm")}
        </Button>
      </div>

      <div className="mb-4 flex items-center gap-2 text-sm text-[var(--bv-ink-3)]">
        <Volume2Icon className="size-4" />
        <span>{phaseLabel}</span>
      </div>

      <p className="text-base font-medium leading-7 text-foreground">
        {question.questionText}
      </p>
      {question.helpText ? (
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{question.helpText}</p>
      ) : null}

      <div className="mt-5">
        <Textarea
          aria-label={question.questionText}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={t("voice.placeholder")}
          rows={6}
          value={draft}
        />
      </div>

      {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}

      <div className="mt-5 flex flex-wrap gap-2">
        <Button
          onClick={() => void (phase === "paused" ? resumeInterview() : pauseInterview())}
          type="button"
          variant="outline"
        >
          {phase === "paused" ? <PlayIcon /> : <PauseIcon />}
          {phase === "paused" ? t("voice.resume") : t("voice.pause")}
        </Button>
        <Button
          onClick={() => void toggleMic()}
          type="button"
          variant={phase === "listening" ? "destructive" : "outline"}
        >
          {phase === "listening" ? <SquareIcon /> : <MicIcon />}
          {phase === "listening" ? t("voice.stopAnswer") : t("voice.answerByVoice")}
        </Button>
        <Button onClick={() => void replayQuestion()} type="button" variant="outline">
          <Volume2Icon />
          {t("voice.hearAgain")}
        </Button>
        <Button onClick={() => void goNext()} type="button">
          {t("voice.next")}
          <SkipForwardIcon className="rtl-flip" />
        </Button>
      </div>

      <p className={cn("mt-4 text-xs leading-5 text-muted-foreground")}>
        {t("voice.hint")}
      </p>
    </div>
  );
}
