import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BrandOwnerNoteEditor } from "@/features/brand-owner-note/components/BrandOwnerNoteEditor";
import type { OwnerNoteRecord } from "@/features/brand-owner-note/history-types";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/i18n/locale-provider", () => ({
  useI18n: () => ({ locale: "fa" }),
}));
vi.mock("@/features/questionnaire/components/QuestionVoiceControl", () => ({
  QuestionVoiceControl: ({
    onStart,
    onPartialTranscript,
    onTranscript,
  }: {
    onStart: () => void;
    onPartialTranscript: (s: string) => void;
    onTranscript: (s: string) => void;
  }) => (
    <>
      <button onClick={onStart}>start voice</button>
      <button onClick={() => onPartialTranscript("رنگ بنفش")}>
        partial voice
      </button>
      <button onClick={() => onTranscript("رنگ بنفش برند")}>final voice</button>
    </>
  ),
}));
const fetchMock = vi.fn();
const record: OwnerNoteRecord = {
  id: "11111111-1111-4111-8111-111111111111",
  brandId: "brand",
  text: "رنگ بنفش",
  source: "text",
  sourceText: "رنگ بنفش",
  attachments: [],
  matches: [
    {
      questionId: "q",
      questionText: "73. رنگ",
      text: "رنگ بنفش",
      before: "اصل",
      after: "اصل رنگ بنفش",
    },
  ],
  status: "APPLIED",
  error: null,
  revision: 1,
  createdAt: "2026-12-29T00:00:00Z",
  updatedAt: "2026-12-29T00:00:00Z",
};
beforeEach(() => {
  vi.clearAllMocks();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
const empty = { items: [], total: 0 };
describe("Owner considerations", () => {
  it("keeps interim speech visible and replaces it with the final transcript", () => {
    render(
      <BrandOwnerNoteEditor
        brandId="brand"
        initialNote="قبلی"
        initialHistory={empty}
        canEdit
      />,
    );
    fireEvent.click(screen.getByText("start voice"));
    fireEvent.click(screen.getByText("partial voice"));
    expect(screen.getByRole("textbox")).toHaveValue("قبلی رنگ بنفش");
    fireEvent.click(screen.getByText("final voice"));
    expect(screen.getByRole("textbox")).toHaveValue("قبلی رنگ بنفش برند");
  });
  it("extracts into the existing draft and submits the edited text", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ text: "متن فایل" }) });
    render(<BrandOwnerNoteEditor brandId="brand" initialNote="نوشته قبلی" initialHistory={empty} canEdit />);
    const file = new File(["متن فایل"], "note.txt", { type: "text/plain" });
    fireEvent.change(screen.getByLabelText("افزودن پیوست"), { target: { files: [file] } });
    await waitFor(() => expect(screen.getByRole("textbox")).toHaveValue("نوشته قبلی\n\nمتن فایل"));
    expect(fetchMock.mock.calls[0][0]).toBe("/api/owner-notes/brand/extract");
    expect((fetchMock.mock.calls[0][1].body as FormData).getAll("files")).toEqual([file]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "متن ویرایش‌شده" } });
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => record });
    fireEvent.click(screen.getByText("ارسال و اجرای دستور"));
    expect(await screen.findByText("73. رنگ")).toBeInTheDocument();
    const form = fetchMock.mock.calls[1][1].body as FormData;
    expect(form.get("text")).toBe("متن ویرایش‌شده");
    expect(form.get("source")).toBe("text");
    expect(form.getAll("files")).toEqual([]);
    expect(screen.getByRole("textbox")).toHaveValue("");
  });
  it("edits using the saved revision and deletes only after the inline confirmation", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ ...record, text: "زرد", revision: 2 }),
    });
    render(
      <BrandOwnerNoteEditor
        brandId="brand"
        initialNote=""
        initialHistory={{ items: [record], total: 1 }}
        canEdit
      />,
    );
    fireEvent.click(screen.getByText("ویرایش"));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "زرد" } });
    fireEvent.click(screen.getByText("ارسال و اجرای دستور"));
    await waitFor(() => expect(screen.getByRole("textbox")).toHaveValue(""));
    expect((fetchMock.mock.calls[0][1].body as FormData).get("revision")).toBe(
      "1",
    );
    fireEvent.click(screen.getByText("حذف"));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText("تأیید حذف ملاحظه و افزوده‌های آن"));
    await waitFor(() => expect(screen.queryByText("73. رنگ")).toBeNull());
    expect(fetchMock.mock.calls[1][0]).toContain("revision=2");
  });
  it("fills an empty draft from upload before allowing submission", async () => {
    let finish!: (value: unknown) => void;
    fetchMock.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    render(<BrandOwnerNoteEditor brandId="brand" initialNote="" initialHistory={empty} canEdit />);
    const send = screen.getByRole("button", { name: "ارسال و اجرای دستور" });
    expect(send).toBeDisabled();
    const input = screen.getByLabelText("افزودن پیوست");
    const open = vi.spyOn(input, "click");
    fireEvent.click(screen.getByRole("button", { name: "آپلود فایل و افزودن اطلاعات" }));
    expect(open).toHaveBeenCalledOnce();
    fireEvent.change(input, { target: { files: [new File(["متن"], "note.txt")] } });
    expect(screen.getByRole("textbox")).toHaveAttribute("readonly");
    expect(send).toBeDisabled();
    expect(input).toBeDisabled();
    finish({ ok: true, json: async () => ({ text: "متن استخراج‌شده" }) });
    await waitFor(() => expect(screen.getByRole("textbox")).toHaveValue("متن استخراج‌شده"));
    expect(send).toBeEnabled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("preserves text on extraction failure and invalid file selection", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, json: async () => ({ message: "خواندن فایل انجام نشد" }) });
    render(<BrandOwnerNoteEditor brandId="brand" initialNote="نوشته قبلی" initialHistory={empty} canEdit />);
    const input = screen.getByLabelText("افزودن پیوست");
    const file = (name: string) => new File(["text"], name);
    fireEvent.change(input, { target: { files: [file("one.txt")] } });
    expect(await screen.findByRole("alert")).toHaveTextContent("خواندن فایل انجام نشد");
    expect(screen.getByRole("textbox")).toHaveValue("نوشته قبلی");
    expect(screen.getByRole("textbox")).not.toHaveAttribute("readonly");
    fireEvent.change(input, { target: { files: [file("1.txt"), file("2.txt"), file("3.txt"), file("4.txt")] } });
    expect(screen.getByRole("alert")).toHaveTextContent("حداکثر ۳ فایل");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("textbox")).toHaveValue("نوشته قبلی");
  });
  it("preserves the draft when combined extracted text exceeds the input limit", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ text: "a".repeat(8000) }) });
    render(<BrandOwnerNoteEditor brandId="brand" initialNote="نوشته قبلی" initialHistory={empty} canEdit />);
    fireEvent.change(screen.getByLabelText("افزودن پیوست"), { target: { files: [new File(["text"], "note.txt")] } });
    expect(await screen.findByRole("alert")).toHaveTextContent("۸۰۰۰");
    expect(screen.getByRole("textbox")).toHaveValue("نوشته قبلی");
  });
  it("retains previously saved attachments when editing a historical note", async () => {
    const saved = { ...record, attachments: [{ id: "file-1", name: "old.txt", mimeType: "text/plain", size: 20 }] };
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => saved });
    render(<BrandOwnerNoteEditor brandId="brand" initialNote="" initialHistory={{ items: [saved], total: 1 }} canEdit />);
    expect(screen.getByRole("link", { name: "old.txt" })).toHaveAttribute("download");
    fireEvent.click(screen.getByRole("button", { name: "ویرایش" }));
    fireEvent.click(screen.getByRole("button", { name: "ارسال و اجرای دستور" }));
    await waitFor(() => expect(screen.getByRole("textbox")).toHaveValue(""));
    expect((fetchMock.mock.calls[0][1].body as FormData).get("keepAttachments")).toBe('["file-1"]');
  });
  it("keeps failures in history with a retry control", () => {
    render(
      <BrandOwnerNoteEditor
        brandId="brand"
        initialNote=""
        initialHistory={{
          items: [
            { ...record, status: "FAILED", matches: [], error: "تلاش مجدد" },
          ],
          total: 1,
        }}
        canEdit
      />,
    );
    expect(screen.getByText("تلاش مجدد برای تطبیق")).toBeInTheDocument();
    expect(screen.getByText("رنگ بنفش")).toBeInTheDocument();
  });
  it("lets readers view history without mutation controls", () => {
    render(
      <BrandOwnerNoteEditor
        brandId="brand"
        initialNote=""
        initialHistory={{ items: [record], total: 1 }}
        canEdit={false}
      />,
    );
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByText("ویرایش")).toBeNull();
    expect(screen.getByText("73. رنگ")).toBeInTheDocument();
  });
});
