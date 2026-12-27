import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { VoiceInterview } from "@/features/questionnaire/components/VoiceInterview";
import type { IntakeQuestion } from "@/features/questionnaire/types";

const questions: IntakeQuestion[] = [
  {
    id: "question-1",
    sectionId: "section-1",
    key: "COMPANY_NAME",
    questionText: "What is the strategic role of the company?",
    helpText: "Use concise executive language.",
    inputType: "textarea",
    isRequired: true,
    orderIndex: 1,
    validationSchema: null,
  },
  {
    id: "question-2",
    sectionId: "section-1",
    key: "COMPANY_WEBSITE",
    questionText: "What is the company website?",
    helpText: null,
    inputType: "textarea",
    isRequired: true,
    orderIndex: 2,
    validationSchema: null,
  },
];

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function stubVoiceApis() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/voice/status")) {
        return new Response(
          JSON.stringify({
            ttsProvider: "browser",
            sttProvider: "browser",
            ttsReady: true,
            sttReady: true,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({ provider: "browser" }), { status: 409 });
    }),
  );

  const speak = vi.fn();
  const cancel = vi.fn();
  const pause = vi.fn();
  const resume = vi.fn();
  vi.stubGlobal("speechSynthesis", {
    speak,
    cancel,
    pause,
    resume,
    getVoices: () => [{ name: "Samantha", lang: "en-US", voiceURI: "Samantha" }],
    onvoiceschanged: null,
  });
  vi.stubGlobal(
    "SpeechSynthesisUtterance",
    class {
      text: string;
      rate = 1;
      pitch = 1;
      volume = 1;
      voice: unknown;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    },
  );

  return { speak, pause, resume };
}

describe("VoiceInterview", () => {
  it("asks the question, accepts a typed answer, and moves next", async () => {
    stubVoiceApis();
    const user = userEvent.setup();
    const onAnswer = vi.fn();
    const onMarkDone = vi.fn();

    render(
      <VoiceInterview
        answers={{}}
        onAnswer={onAnswer}
        onExit={vi.fn()}
        onFinished={vi.fn()}
        onMarkDone={onMarkDone}
        questions={questions}
        sectionTitle="Company"
      />,
    );

    expect(
      await screen.findByText("What is the strategic role of the company?"),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Pause" })).toBeVisible();
    expect(screen.getByRole("button", { name: /Answer by voice|Stop voice answer/ })).toBeVisible();

    await user.type(
      screen.getByLabelText("What is the strategic role of the company?"),
      "We design calm tools.",
    );
    await user.click(screen.getByRole("button", { name: "Next" }));

    await waitFor(() => {
      expect(onAnswer).toHaveBeenCalledWith("question-1", "We design calm tools.");
    });
    expect(onMarkDone).toHaveBeenCalledWith("question-1", "We design calm tools.");
    expect(await screen.findByText("What is the company website?")).toBeVisible();
  });

  it("pauses and resumes the spoken question", async () => {
    const apis = stubVoiceApis();
    const user = userEvent.setup();

    render(
      <VoiceInterview
        answers={{}}
        onAnswer={vi.fn()}
        onExit={vi.fn()}
        onFinished={vi.fn()}
        onMarkDone={vi.fn()}
        questions={questions}
        sectionTitle="Company"
      />,
    );

    await screen.findByText("What is the strategic role of the company?");
    await user.click(screen.getByRole("button", { name: "Pause" }));
    expect(screen.getByRole("button", { name: "Resume" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Resume" }));
    expect(screen.getByRole("button", { name: "Pause" })).toBeVisible();
    expect(apis.pause).toHaveBeenCalled();
    expect(apis.resume).toHaveBeenCalled();
  });
});
