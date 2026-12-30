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
  it.each([null, "", "  ", [] as string[]])("opens the input immediately for an unanswered question (%j)", value => {
    render(<BrainAnswerEditor question={question} session={session} value={value} canEdit />);
    expect(screen.getByRole("textbox")).toBeVisible();
    expect(screen.getByText("ثبت پاسخ — متن، صدا یا فایل").closest("details")).toHaveAttribute("open");
    expect(screen.queryByText("هنوز پاسخی ثبت نشده است.")).toBeNull();
    expect(screen.getByRole("button", { name: "آپلود فایل و افزودن اطلاعات" })).toBeVisible();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("keeps empty questions read-only for readers", () => {
    render(<BrainAnswerEditor question={question} session={session} value={null} canEdit={false} />);
    expect(screen.getByText("هنوز پاسخی ثبت نشده است.")).toBeVisible();
    expect(screen.queryByRole("textbox")).toBeNull();
  });
  it("shows only the command editor and places send beside voice", () => {
    view();
    expect(screen.getByText("بنفش", { selector: "p" })).toBeInTheDocument();
    expect(screen.queryByText("ویرایش پاسخ با متن، صدا یا فایل")).toBeNull();
    fireEvent.click(
      screen.getByText("تغییر پاسخ با دستور — گفتگو، صدا یا فایل"),
    );
    expect(screen.getByRole("textbox")).toHaveValue("بنفش");
    expect(screen.getByRole("heading", { name: "رنگ برند" })).toBeVisible();
    expect(screen.queryByText("دستور تازه برای مغز برند")).toBeNull();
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
  it("replaces the answer with the edited text and retains the saved answer", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        id: "note",
        brandId: "brand",
        text: "دستور",
        source: "text",
        attachments: [],
        matches: [{ questionId: "q", before: "بنفش", after: "آبی", text: "آبی", operation: "replace" }],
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
      target: { value: "آبی" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "ارسال و اجرای دستور" }),
    );
    await waitFor(() =>
      expect(screen.getByRole("textbox")).toHaveValue("آبی"),
    );
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe("/api/owner-notes/brand");
    expect(fetchMock.mock.calls[0][1].method).toBe("POST");
    expect((fetchMock.mock.calls[0][1].body as FormData).get("text")).toBe(
      "پاسخ سؤال 1 (رنگ برند) را با متن زیر جایگزین کن:\nآبی",
    );
  });
  it("keeps readers read-only", () => {
    view(false);
    expect(screen.queryByRole("button")).toBeNull();
    expect(
      screen.queryByText("تغییر پاسخ با دستور — گفتگو، صدا یا فایل"),
    ).toBeNull();
    expect(screen.getByText("بنفش", { selector: "p" })).toBeInTheDocument();
  });
  it("preserves content while rendering PDF bullets and Persian numbered lists", () => {
    expect(
      formatBrainAnswer("اول ●\n\n• دوم\n\n۱. Brand #542E91\n۲. نظری"),
    ).toBe("- اول\n\n- دوم\n\n1. Brand #542E91\n2. نظری");
    expect(formatBrainAnswer("```text\n۱. literal\n```")).toContain(
      "۱. literal",
    );
  });
  it("requires brand selection and preserves member restrictions", () => {
    expect(studioVisible({}, "A")).toBe(false);
    expect(studioVisible({ A: true }, "A")).toBe(true);
    expect(studioVisible({ A: false }, "A")).toBe(false);
    expect(userAgentEnabled(null)).toBe(true);
    expect(userAgentEnabled(undefined)).toBe(true);
    expect(userAgentEnabled(false)).toBe(false);
  });
});

it("extracts an upload into the editable answer and clears only this draft", async () => {
  fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ text: "متن فایل" }) });
  const { container } = view();
  container.querySelector("details")!.open = true;
  fireEvent.change(screen.getByLabelText("افزودن پیوست"), { target: { files: [new File(["text"], "answer.txt", { type: "text/plain" })] } });
  await waitFor(() => expect(screen.getByRole("textbox")).toHaveValue("بنفش\n\nمتن فایل"));
  expect(fetchMock.mock.calls[0][0]).toBe("/api/owner-notes/brand/extract");
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "ویرایش متن فایل" } });
  fireEvent.click(screen.getByRole("button", { name: "پاک کردن پیش‌نویس" }));
  expect(screen.getByRole("textbox")).toHaveValue("");
  expect(screen.getByText("بنفش", { selector: "p" })).toBeVisible();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("preserves the draft when extraction fails and blocks changes while extracting", async () => {
  let finish!: (value: unknown) => void;
  fetchMock.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const { container } = view();
  container.querySelector("details")!.open = true;
  fireEvent.change(screen.getByLabelText("افزودن پیوست"), { target: { files: [new File(["text"], "answer.txt")] } });
  expect(screen.getByRole("textbox")).toHaveAttribute("readonly");
  expect(screen.getByRole("button", { name: "پاک کردن پیش‌نویس" })).toBeDisabled();
  finish({ ok: false, json: async () => ({ message: "خواندن فایل انجام نشد" }) });
  await waitFor(() => expect(screen.getByRole("textbox")).not.toHaveAttribute("readonly"));
  expect(screen.getByRole("textbox")).toHaveValue("بنفش");
  expect(screen.getByText("خواندن فایل انجام نشد")).toBeVisible();
});

it("submits the edited extraction as text without reattaching the original file", async () => {
  fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ text: "متن فایل" }) });
  const { container } = view();
  container.querySelector("details")!.open = true;
  fireEvent.change(screen.getByLabelText("افزودن پیوست"), { target: { files: [new File(["text"], "answer.txt")] } });
  await waitFor(() => expect(screen.getByRole("textbox")).toHaveValue("بنفش\n\nمتن فایل"));
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "متن اصلاح‌شده" } });
  fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ id: "note", brandId: "brand", status: "APPLIED", matches: [{ questionId: "q", after: "متن اصلاح‌شده" }], attachments: [], reply: "انجام شد" }) });
  fireEvent.click(screen.getByRole("button", { name: "ارسال و اجرای دستور" }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  const form = fetchMock.mock.calls[1][1].body as FormData;
  expect(form.get("text")).toBe("پاسخ سؤال 1 (رنگ برند) را با متن زیر جایگزین کن:\nمتن اصلاح‌شده");
  expect(form.getAll("files")).toEqual([]);
  await waitFor(() => expect(screen.getByText("انجام شد")).toBeVisible());
});

it.each([null, "", "   "])("saves an empty answer for %j without invoking command processing", async value => {
  const onApplied = vi.fn();
  fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ saved: true }) });
  render(<BrainAnswerEditor question={question} session={session} value={value} canEdit onApplied={onApplied} />);
  const send = screen.getByRole("button", { name: "ارسال و اجرای دستور" });
  expect(send).toBeEnabled();
  fireEvent.click(send);
  await waitFor(() => expect(onApplied).toHaveBeenCalledOnce());
  expect(fetchMock).toHaveBeenCalledOnce();
  expect(fetchMock.mock.calls[0][0]).toBe("/api/brain/answers");
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ brandId: "brand", questionId: "q", value: "", expectedText: "" });
  expect(screen.getByText("پاسخ خالی ذخیره شد.")).toBeVisible();
});

it("clears an existing answer with its original value as the conflict baseline", async () => {
  fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ saved: true }) });
  const { container } = view();
  container.querySelector("details")!.open = true;
  fireEvent.click(screen.getByRole("button", { name: "پاک کردن پیش‌نویس" }));
  fireEvent.click(screen.getByRole("button", { name: "ارسال و اجرای دستور" }));
  await waitFor(() => expect(screen.getByText("پاسخ خالی ذخیره شد.")).toBeVisible());
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ brandId: "brand", questionId: "q", value: "", expectedText: "بنفش" });
});

it("does not report success when an empty save conflicts", async () => {
  const onApplied = vi.fn();
  fetchMock.mockResolvedValueOnce({ ok: false, json: async () => ({ message: "پاسخ تغییر کرده است" }) });
  render(<BrainAnswerEditor question={question} session={session} value="" canEdit onApplied={onApplied} />);
  fireEvent.click(screen.getByRole("button", { name: "ارسال و اجرای دستور" }));
  await waitFor(() => expect(screen.getByText("پاسخ تغییر کرده است")).toBeVisible());
  expect(onApplied).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "ارسال و اجرای دستور" })).toBeEnabled();
});
