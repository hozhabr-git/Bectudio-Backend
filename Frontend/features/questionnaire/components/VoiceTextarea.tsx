"use client";

import { useCallback, useRef, useState, type ComponentProps } from "react";
import { Textarea } from "@/components/ui/textarea";
import { QuestionVoiceControl } from "./QuestionVoiceControl";
import { useI18n } from "@/lib/i18n/locale-provider";

type Props = Omit<ComponentProps<typeof Textarea>, "value" | "defaultValue" | "onChange"> & {
  value: string;
  onValueChange: (value: string) => void;
  onRecordingChange?: (active: boolean) => void;
};

/** Cumulative partial results replace the current voice segment, not prior text. */
export function VoiceTextarea({ value, onValueChange, onRecordingChange, disabled, readOnly, maxLength, ...props }: Props) {
  const { dir } = useI18n();
  const base = useRef("");
  const [recording, setRecording] = useState(false);
  function applyTranscript(text: string) {
    const spoken = text.trim();
    const next = [base.current.trimEnd(), spoken].filter(Boolean).join(" ");
    onValueChange(maxLength === undefined ? next : next.slice(0, maxLength));
  }
  const activeChange = useCallback((active: boolean) => {
    setRecording(active);
    onRecordingChange?.(active);
  }, [onRecordingChange]);
  return <div className="space-y-2">
    <Textarea {...props} dir={props.dir ?? dir} value={value} maxLength={maxLength} disabled={disabled} readOnly={readOnly || recording} onChange={event => onValueChange(event.target.value)} />
    {!readOnly && <div className="flex justify-center pt-2"><QuestionVoiceControl disabled={disabled} onStart={() => { base.current = value; }} onPartialTranscript={applyTranscript} onTranscript={applyTranscript} onActiveChange={activeChange} preferLiveBrowser /></div>}
  </div>;
}
