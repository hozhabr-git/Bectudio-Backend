import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/questionnaire/actions", () => ({
  autosaveIntakeAnswerAction: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: vi.fn(),
  }),
}));

import { QuestionRenderer } from "@/features/questionnaire/components/QuestionRenderer";
import type { IntakeQuestion } from "@/features/questionnaire/types";

const question: IntakeQuestion = {
  id: "question-1",
  sectionId: "section-1",
  key: "COMPANY_NAME",
  questionText: "What is the strategic role of the company?",
  helpText: "Use concise executive language.",
  inputType: "textarea",
  isRequired: true,
  orderIndex: 1,
  validationSchema: null,
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function stubVoiceApis() {
  type RecognitionResultEvent = {
    resultIndex: number;
    results: ArrayLike<{
      isFinal: boolean;
      0: { transcript: string };
    }>;
  };
  let activeRecognition: {
    onresult: ((event: RecognitionResultEvent) => void) | null;
  } | null = null;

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
  const recognitionStart = vi.fn();
  const recognitionStop = vi.fn();
  vi.stubGlobal("speechSynthesis", {
    speak,
    cancel: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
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
  vi.stubGlobal(
    "SpeechRecognition",
    class {
      lang = "";
      continuous = false;
      interimResults = false;
      onresult: ((event: RecognitionResultEvent) => void) | null = null;
      onerror = null;
      onend = null;
      start = recognitionStart;
      stop = recognitionStop;

      constructor() {
        activeRecognition = {
          onresult: (event) => this.onresult?.(event),
        };
      }
    },
  );

  return {
    speak,
    recognitionStart,
    emitPartial(text: string) {
      activeRecognition?.onresult?.({
        resultIndex: 0,
        results: [{ isFinal: false, 0: { transcript: text } }],
      });
    },
  };
}

describe("per-question voice", () => {
  it("starts listening without speaking the question", async () => {
    const apis = stubVoiceApis();
    const user = userEvent.setup();

    render(
      <QuestionRenderer
        onQueuedChange={vi.fn()}
        question={question}
        sessionId="session-1"
        value={null}
      />,
    );

    const microphone = screen.getByRole("button", {
      name: "Answer this question by voice",
    });
    expect(microphone).toHaveClass(
      "size-12",
      "rounded-full",
      "bg-[var(--bv-accent-tint)]",
    );
    expect(microphone.parentElement?.parentElement).toHaveClass(
      "justify-center",
    );

    await user.click(microphone);

    await waitFor(() => {
      expect(apis.recognitionStart).toHaveBeenCalled();
    });
    expect(apis.speak).not.toHaveBeenCalled();
    expect(screen.getByText("Listening for your answer")).toBeVisible();

    act(() => {
      apis.emitPartial("Live spoken answer");
    });

    await waitFor(() => {
      expect(screen.getByRole("textbox")).toHaveValue("Live spoken answer");
    });

    await user.click(
      screen.getByRole("button", { name: "Stop voice answer" }),
    );
    expect(screen.getByRole("textbox")).toHaveValue("Live spoken answer");
  });
});
