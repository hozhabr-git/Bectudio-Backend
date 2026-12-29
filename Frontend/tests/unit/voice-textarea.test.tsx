import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/questionnaire/components/QuestionVoiceControl", () => ({
  QuestionVoiceControl: ({ onStart, onPartialTranscript, onTranscript, onActiveChange, disabled }: {
    onStart: () => void; onPartialTranscript: (value: string) => void; onTranscript: (value: string) => void; onActiveChange: (value: boolean) => void; disabled?: boolean;
  }) => <>
    <button disabled={disabled} onClick={() => { onStart(); onActiveChange(true); onPartialTranscript("گفتار"); }}>Record</button>
    <button onClick={() => onPartialTranscript("گفتار زنده")}>Partial</button>
    <button onClick={() => { onTranscript("گفتار زنده کامل"); onActiveChange(false); }}>Finish</button>
  </>,
}));
import { VoiceTextarea } from "@/features/questionnaire/components/VoiceTextarea";
import { LocaleProvider } from "@/lib/i18n/locale-provider";

function Editor({ readOnly = false, maxLength }: { readOnly?: boolean; maxLength?: number }) {
  const [text, setText] = useState("متن قبلی");
  return <LocaleProvider locale="fa"><VoiceTextarea aria-label="متن" value={text} onValueChange={setText} readOnly={readOnly} maxLength={maxLength} /></LocaleProvider>;
}
describe("live voice text field", () => {
  it("preserves existing text and replaces cumulative partials without duplication", () => {
    render(<Editor />);
    fireEvent.click(screen.getByText("Record"));
    expect(screen.getByRole("textbox")).toHaveValue("متن قبلی گفتار");
    expect(screen.getByRole("textbox")).toHaveAttribute("readonly");
    expect(screen.getByRole("textbox")).toHaveAttribute("dir", "rtl");
    fireEvent.click(screen.getByText("Partial"));
    expect(screen.getByRole("textbox")).toHaveValue("متن قبلی گفتار زنده");
    fireEvent.click(screen.getByText("Finish"));
    expect(screen.getByRole("textbox")).toHaveValue("متن قبلی گفتار زنده کامل");
    expect(screen.getByRole("textbox")).not.toHaveAttribute("readonly");
  });
  it("honors the field length limit", () => {
    render(<Editor maxLength={12} />);
    fireEvent.click(screen.getByText("Record"));
    fireEvent.click(screen.getByText("Finish"));
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toHaveLength(12);
  });
  it("does not offer dictation on a read-only field", () => {
    render(<Editor readOnly />);
    expect(screen.queryByText("Record")).toBeNull();
  });
});
