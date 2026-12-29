import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BrainAnswerEditor } from "@/features/brand-world/BrainAnswerEditor";
import { formatBrainAnswer } from "@/features/brand-world/answer-format";
import {
  studioVisible,
  userAgentEnabled,
} from "@/features/agents/studio-visibility";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/i18n/locale-provider", () => ({
  useI18n: () => ({ locale: "fa", dir: "rtl" }),
}));
vi.mock("@/features/questionnaire/components/QuestionVoiceControl", () => ({
  QuestionVoiceControl: () => <button>Voice</button>,
}));
const fetchMock = vi.fn();
const question = {
  id: "q",
  sectionId: "s",
  key: "Q1",
  questionText: "رنگ برند",
  helpText: null,
  inputType: "textarea",
  isRequired: true,
  orderIndex: 1,
  validationSchema: null,
};
const session = {
  id: "session",
  brandId: "brand",
  status: "SUBMITTED",
  completionPercent: 100,
  lockedAt: "2026-01-01",
  lockedBy: "owner",
};
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
});
function view(canEdit = true) {
  return render(
    <BrainAnswerEditor
      question={question}
      session={session}
      value="بنفش"
      canEdit={canEdit}
    />,
  );
}
describe("Brain answer commands", () => {
  it("shows only the command editor and places send beside voice", () => {
    view();
    expect(screen.getByText("بنفش")).toBeInTheDocument();
    expect(screen.queryByText("ویرایش پاسخ با متن، صدا یا فایل")).toBeNull();
    fireEvent.click(
      screen.getByText("تغییر پاسخ با دستور — گفتگو، صدا یا فایل"),
    );
    expect(screen.getByRole("textbox")).toHaveValue(
      "در پاسخ سؤال 1 (رنگ برند): ",
    );
    const controls = screen.getByRole("group", {
      name: "ارسال دستور و ضبط صدا",
    });
    expect(
      within(controls).getByRole("button", { name: "Voice" }),
    ).toBeInTheDocument();
    expect(
      within(controls).getByRole("button", { name: "ارسال و اجرای دستور" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "آپلود فایل و افزودن اطلاعات" }),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("sends edits through owner commands and retains the question context for the next command", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        id: "note",
        brandId: "brand",
        text: "دستور",
        source: "text",
        attachments: [],
        matches: [],
        revision: 1,
        status: "APPLIED",
        reply: "انجام شد",
      }),
    });
    view();
    fireEvent.click(
      screen.getByText("تغییر پاسخ با دستور — گفتگو، صدا یا فایل"),
    );
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "در پاسخ سؤال 1 (رنگ برند): رنگ را آبی کن" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "ارسال و اجرای دستور" }),
    );
    await waitFor(() =>
      expect(screen.getByRole("textbox")).toHaveValue(
        "در پاسخ سؤال 1 (رنگ برند): ",
      ),
    );
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe("/api/owner-notes/brand");
    expect(fetchMock.mock.calls[0][1].method).toBe("POST");
    expect((fetchMock.mock.calls[0][1].body as FormData).get("text")).toBe(
      "در پاسخ سؤال 1 (رنگ برند): رنگ را آبی کن",
    );
  });
  it("keeps readers read-only", () => {
    view(false);
    expect(screen.queryByRole("button")).toBeNull();
    expect(
      screen.queryByText("تغییر پاسخ با دستور — گفتگو، صدا یا فایل"),
    ).toBeNull();
    expect(screen.getByText("بنفش")).toBeInTheDocument();
  });
  it("preserves content while rendering PDF bullets and Persian numbered lists", () => {
    expect(
      formatBrainAnswer("اول ●\n\n• دوم\n\n۱. Brand #542E91\n۲. نظری"),
    ).toBe("- اول\n\n- دوم\n\n1. Brand #542E91\n2. نظری");
    expect(formatBrainAnswer("```text\n۱. literal\n```")).toContain(
      "۱. literal",
    );
  });
  it("defaults to enabled but preserves explicit restrictions", () => {
    expect(studioVisible({}, "A")).toBe(true);
    expect(studioVisible({ A: false }, "A")).toBe(false);
    expect(userAgentEnabled(null)).toBe(true);
    expect(userAgentEnabled(undefined)).toBe(true);
    expect(userAgentEnabled(false)).toBe(false);
  });
});
