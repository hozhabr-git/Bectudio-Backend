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
  it("saves text and files then displays matched questions below the editor", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => record });
    render(
      <BrandOwnerNoteEditor
        brandId="brand"
        initialNote="رنگ بنفش"
        initialHistory={empty}
        canEdit
      />,
    );
    const file = new File(["رنگ بنفش"], "note.txt", { type: "text/plain" });
    fireEvent.change(screen.getByLabelText("افزودن پیوست"), {
      target: { files: [file] },
    });
    fireEvent.click(screen.getByText("ارسال و اجرای دستور"));
    expect(await screen.findByText("73. رنگ")).toBeInTheDocument();
    const form = fetchMock.mock.calls[0][1].body as FormData;
    expect(form.get("text")).toBe("رنگ بنفش");
    expect(form.get("source")).toBe("mixed");
    expect(form.getAll("files")).toHaveLength(1);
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
  it("submits files without text and keeps their download and change history", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        ...record,
        text: "",
        source: "attachment",
        attachments: [
          {
            id: "file-1",
            name: "owner-decision.txt",
            mimeType: "text/plain",
            size: 20,
          },
        ],
      }),
    });
    render(
      <BrandOwnerNoteEditor
        brandId="brand"
        initialNote=""
        initialHistory={empty}
        canEdit
      />,
    );
    expect(
      screen.getByRole("button", { name: "ارسال و اجرای دستور" }),
    ).toBeDisabled();
    const input = screen.getByLabelText("افزودن پیوست");
    const open = vi.spyOn(input, "click");
    fireEvent.click(
      screen.getByRole("button", { name: "آپلود فایل و افزودن اطلاعات" }),
    );
    expect(open).toHaveBeenCalledOnce();
    fireEvent.change(input, {
      target: {
        files: [
          new File(["رنگ بنفش"], "owner-decision.txt", { type: "text/plain" }),
        ],
      },
    });
    expect(
      screen.getByRole("list", { name: "فایل‌های آماده ارسال" }),
    ).toHaveTextContent("owner-decision.txt");
    fireEvent.click(
      screen.getByRole("button", { name: "ارسال فایل و افزودن اطلاعات" }),
    );
    expect(
      await screen.findByRole("link", { name: "owner-decision.txt" }),
    ).toHaveAttribute("download");
    expect(screen.getByText("73. رنگ")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ویرایش" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "حذف" })).toBeInTheDocument();
    const form = fetchMock.mock.calls[0][1].body as FormData;
    expect(form.get("text")).toBe("");
    expect(form.get("source")).toBe("attachment");
    expect(form.getAll("files")).toHaveLength(1);
    expect(
      screen.queryByRole("list", { name: "فایل‌های آماده ارسال" }),
    ).toBeNull();
  });
  it("accumulates selected files, preserves them on invalid selection and removes a draft file", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => record });
    render(
      <BrandOwnerNoteEditor
        brandId="brand"
        initialNote=""
        initialHistory={empty}
        canEdit
        compact
      />,
    );
    const input = screen.getByLabelText("افزودن پیوست");
    const file = (name: string) =>
      new File(["information"], name, { type: "text/plain" });
    fireEvent.change(input, { target: { files: [file("one.txt")] } });
    fireEvent.change(input, { target: { files: [file("two.txt")] } });
    fireEvent.change(input, {
      target: { files: [file("three.txt"), file("four.txt")] },
    });
    expect(screen.getByRole("alert")).toHaveTextContent("حداکثر ۳ فایل");
    expect(screen.getByText("one.txt")).toBeInTheDocument();
    expect(screen.getByText("two.txt")).toBeInTheDocument();
    expect(screen.queryByText("three.txt")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "حذف فایل: one.txt" }));
    expect(screen.queryByText("one.txt")).toBeNull();
    fireEvent.change(input, { target: { files: [file("three.txt")] } });
    fireEvent.click(
      screen.getByRole("button", { name: "ارسال فایل و افزودن اطلاعات" }),
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    const files = (fetchMock.mock.calls[0][1].body as FormData).getAll(
      "files",
    ) as File[];
    expect(files.map((file) => file.name)).toEqual(["two.txt", "three.txt"]);
    await waitFor(() =>
      expect(
        screen.queryByRole("list", { name: "فایل‌های آماده ارسال" }),
      ).toBeNull(),
    );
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
