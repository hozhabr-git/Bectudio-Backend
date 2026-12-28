import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

vi.mock(
  "@/features/questionnaire/components/QuestionVoiceControl",
  () => ({
    QuestionVoiceControl: ({
      onPartialTranscript,
      onStart,
      preferLiveBrowser,
    }: {
      onPartialTranscript?: (text: string) => void;
      onStart?: () => void;
      preferLiveBrowser?: boolean;
    }) => (
      <button
        aria-label="Voice input"
        data-live-browser={preferLiveBrowser ? "true" : "false"}
        onClick={() => {
          onStart?.();
          onPartialTranscript?.("متن در حال گفتگو");
        }}
        type="button"
      >
        Voice input
      </button>
    ),
  }),
);

import { BrandOwnerNoteEditor } from "@/features/brand-owner-note/components/BrandOwnerNoteEditor";
import { LocaleProvider } from "@/lib/i18n/locale-provider";

describe("brand owner note editor", () => {
  it("writes the ongoing voice transcript into the note field", () => {
    render(
      <LocaleProvider locale="fa">
        <BrandOwnerNoteEditor
          brandId="brand-1"
          canEdit
          initialNote="متن قبلی"
        />
      </LocaleProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Voice input" }));

    expect(screen.getByRole("button", { name: "Voice input" })).toHaveAttribute(
      "data-live-browser",
      "true",
    );
    expect(screen.getByRole("textbox")).toHaveValue(
      "متن قبلی متن در حال گفتگو",
    );
    expect(screen.queryByText("دیکته با صدا")).toBeNull();
  });
});
