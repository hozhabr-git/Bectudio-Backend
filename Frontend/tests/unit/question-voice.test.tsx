import { render, screen, waitFor } from "@testing-library/react";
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

  return { speak };
}

describe("per-question voice", () => {
  it("starts speaking that question when the speech icon is clicked", async () => {
    const apis = stubVoiceApis();
    const user = userEvent.setup();

    render(
      <QuestionRenderer
        question={question}
        sessionId="session-1"
        value={null}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: "Start voice for this question" }),
    );

    await waitFor(() => {
      expect(apis.speak).toHaveBeenCalled();
    });
    const utterance = apis.speak.mock.calls[0]?.[0] as { text?: string };
    expect(utterance.text).toContain("What is the strategic role of the company?");
    expect(screen.getByText("Asking the question")).toBeVisible();
  });
});
