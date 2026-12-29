import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { BrainAttachments } from "@/features/brain-attachments/BrainAttachments";
import { buildBrainAttachmentKnowledge } from "@/features/brain-attachments/knowledge";
import type { BrainAttachment } from "@/features/brain-attachments/types";
vi.mock("@/lib/i18n/locale-provider", () => ({
  useI18n: () => ({ locale: "fa", dir: "rtl" }),
}));
vi.mock("@/features/questionnaire/components/QuestionVoiceControl", () => ({
  QuestionVoiceControl: () => null,
}));
const fetchMock = vi.fn();
const reference: BrainAttachment = {
  id: "a",
  brandId: "brand",
  questionId: "q",
  title: "لوگوی اصلی",
  kind: "logo",
  description: "نسبت اصلی حفظ شود",
  extractedText: "نشان بنفش",
  file: { id: "a", name: "logo.txt", mimeType: "text/plain", size: 24 },
  revision: 1,
  createdAt: "2026-12-29",
  updatedAt: "2026-12-29",
};
beforeEach(() => {
  vi.clearAllMocks();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
describe("Brain attachments", () => {
  it("includes titled references, owner constraints and linked questions in shared knowledge", () => {
    const result = buildBrainAttachmentKnowledge([reference], "brand", "لوگو");
    expect(result.context).toContain("نسبت اصلی حفظ شود");
    expect(result.context).toContain("نشان بنفش");
    expect(result.retrievedSources[0].attributes).toMatchObject({
      sourceType: "brain_attachment",
      questionId: "q",
    });
    expect(() =>
      buildBrainAttachmentKnowledge([reference], "other", "logo"),
    ).toThrow("brand mismatch");
  });
  it("keeps reference context bounded for many documents", () => {
    const result = buildBrainAttachmentKnowledge(
      Array.from({ length: 100 }, (_, i) => ({
        ...reference,
        id: String(i),
        extractedText: "x".repeat(60000),
      })),
      "brand",
      "logo",
    );
    expect(result.context.length).toBeLessThan(80000);
    expect(result.context).toContain("Excerpt");
  });
  it("uploads titled files, then permits revising their description", async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: true, json: async () => [] })
      .mockResolvedValueOnce({ ok: true, json: async () => reference })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ ...reference, title: "لوگوی نهایی", revision: 2 }),
      });
    render(<BrainAttachments brandId="brand" canEdit />);
    await screen.findByText("هنوز پیوستی به مغز برند اضافه نشده است.");
    fireEvent.change(screen.getByLabelText("عنوان پیوست"), {
      target: { value: "لوگوی اصلی" },
    });
    await userEvent.upload(
      screen.getByLabelText("فایل مرجع"),
      new File(["نشان بنفش"], "logo.txt", { type: "text/plain" }),
    );
    fireEvent.submit(screen.getByText("ذخیره در مغز برند").closest("form")!);
    await screen.findByRole("heading", { name: "لوگوی اصلی" });
    expect((fetchMock.mock.calls[1][1].body as FormData).get("title")).toBe(
      "لوگوی اصلی",
    );
    expect(screen.queryByLabelText("سؤال مرتبط")).toBeNull();
    expect(screen.queryByRole("link", { name: /سؤال مرتبط/ })).toBeNull();
    expect(
      (fetchMock.mock.calls[1][1].body as FormData).has("questionId"),
    ).toBe(false);
    fireEvent.click(screen.getByText("ویرایش"));
    fireEvent.change(screen.getByLabelText("عنوان پیوست"), {
      target: { value: "لوگوی نهایی" },
    });
    fireEvent.submit(screen.getByText("ذخیره در مغز برند").closest("form")!);
    await screen.findByRole("heading", { name: "لوگوی نهایی" });
    expect(JSON.parse(fetchMock.mock.calls[2][1].body).revision).toBe(1);
    expect(JSON.parse(fetchMock.mock.calls[2][1].body).questionId).toBeNull();
  });
  it("does not expose mutation controls to readers", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => [reference] });
    render(<BrainAttachments brandId="brand" canEdit={false} />);
    await waitFor(() =>
      expect(screen.getByText("logo.txt")).toBeInTheDocument(),
    );
    expect(screen.queryByText("ویرایش")).toBeNull();
  });
});
