import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BrandOwnerNoteEditor } from "@/features/brand-owner-note/components/BrandOwnerNoteEditor";
import { api } from "@/lib/api";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/api", () => ({ api: vi.fn() }));
vi.mock("@/lib/i18n/locale-provider", () => ({ useI18n: () => ({ locale: "fa", t: (key: string) => key }) }));
vi.mock("@/features/questionnaire/components/QuestionVoiceControl", () => ({
  QuestionVoiceControl: ({ onStart, onPartialTranscript, onTranscript }: { onStart: () => void; onPartialTranscript: (s: string) => void; onTranscript: (s: string) => void }) => <>
    <button onClick={onStart}>start voice</button>
    <button onClick={() => onPartialTranscript("رنگ بنفش")}>partial voice</button>
    <button onClick={() => onTranscript("رنگ بنفش برند")}>final voice</button>
  </>,
}));
beforeEach(() => vi.clearAllMocks());
describe("owner considerations", () => {
  it("shows interim speech in the RTL box and replaces it with final speech without duplication", () => {
    render(<BrandOwnerNoteEditor brandId="brand" initialNote="قبلی" canEdit />);
    fireEvent.click(screen.getByText("start voice"));
    fireEvent.click(screen.getByText("partial voice"));
    expect(screen.getByRole("textbox")).toHaveValue("قبلی رنگ بنفش");
    expect(screen.getByRole("textbox")).toHaveAttribute("dir", "rtl");
    fireEvent.click(screen.getByText("final voice"));
    expect(screen.getByRole("textbox")).toHaveValue("قبلی رنگ بنفش برند");
  });
  it("previews existing answers and sends an append only after confirmation", async () => {
    vi.mocked(api).mockResolvedValueOnce({ ok: true, data: {
      session: { status: "DRAFT" }, sections: [{ title: "گرافیک", questions: [{ id: "color", questionText: "رنگ؟" }] }], answers: { color: "پاسخ قبلی" },
    } } as never).mockResolvedValueOnce({ ok: true, data: {} } as never);
    render(<BrandOwnerNoteEditor brandId="brand" initialNote="نکته تازه" canEdit />);
    fireEvent.click(screen.getByText("افزودن نکات به سؤال‌های مرتبط"));
    fireEvent.click(await screen.findByRole("checkbox"));
    expect(screen.getByText(/پاسخ قبلی/)).toBeInTheDocument();
    expect(api).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText("تأیید افزودن به 1 سؤال"));
    await waitFor(() => expect(api).toHaveBeenCalledWith("brands/brand/intake/append-note", {
      method: "POST", body: JSON.stringify({ questionIds: ["color"], note: "نکته تازه" }),
    }));
  });
  it("does not offer editing to readers", () => {
    render(<BrandOwnerNoteEditor brandId="brand" initialNote="ملاحظه" canEdit={false} />);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByText("start voice")).not.toBeInTheDocument();
  });
});
