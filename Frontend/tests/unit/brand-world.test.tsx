import { mediaFixture } from "../helpers/brand-media";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BrainKnowledgeWorkspace, questionLayer } from "@/features/brand-world/BrainKnowledgeWorkspace";
import { BrandWorld } from "@/features/brand-world/BrandWorld";
import { LocaleProvider } from "@/lib/i18n/locale-provider";
import type { IntakePageData } from "@/features/questionnaire/types";
import { BrandBrainHub } from "@/features/brand-world/BrandBrainHub";
import { BrandVideoGallery } from "@/features/brand-world/BrandVideoGallery";

beforeEach(() => window.history.replaceState(null, "", "/"));
vi.mock("@/features/questionnaire/actions", () => ({ autosaveIntakeAnswerAction: vi.fn() }));
vi.mock("@/features/change-requests/actions", () => ({ createChangeRequestAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

vi.mock("next/image", () => ({ default: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} /> }));

const data: IntakePageData = {
  access: { brandId: "test", brandName: "Nazari", membershipRole: "OWNER", planName: null },
  session: { id: "s", brandId: "test", status: "DRAFT", completionPercent: 67, lockedAt: null, lockedBy: null },
  sections: [1, 46, 63].map((order, index) => ({
    id: `s${index}`, key: `section${index}`, title: `بخش ${index}`, description: null, orderIndex: index, isRequired: true,
    questions: [{ id: `q${index}`, sectionId: `s${index}`, key: `q${index}`, questionText: `سؤال ${index}`, helpText: null, inputType: "textarea", isRequired: true, orderIndex: order, validationSchema: null }],
  })),
  answers: { q0: "رنگ بنفش", q1: "خلق لذت", q2: "" },
  completion: { totalQuestions: 3, answeredQuestions: 2, completionPercent: 67, sections: [] },
  latestSnapshotId: null, markedDoneQuestionIds: null,
};

function workspace() {
  return render(<LocaleProvider locale="fa"><BrainKnowledgeWorkspace canEdit brandName="Nazari" data={data} chat={<p>گفتگوی واقعی</p>} ownerNote={<textarea aria-label="متن ملاحظات" defaultValue="یادداشت قبلی" />} /></LocaleProvider>);
}

describe("brand world design", () => {
  it("keeps the catalog layer boundaries", () => {
    expect([1, 45, 46, 62, 63, 95].map(questionLayer)).toEqual([1, 1, 2, 2, 3, 3]);
  });
  it("searches saved answers and opens the complete answer with an owner command", () => {
    workspace();
    fireEvent.change(screen.getByRole("textbox", { name: "جستجوی دانش برند" }), { target: { value: "بنفش" } });
    expect(screen.queryByText("سؤال 1")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /مؤلفه.*سؤال 0/ }));
    expect(screen.getByRole("dialog")).toHaveTextContent("رنگ بنفش");
    expect(screen.getByText("تغییر پاسخ با دستور — گفتگو، صدا یا فایل")).toBeVisible();
  });
  it("shows the supplied owner editor and preserves it when changing tabs", async () => {
    workspace();
    fireEvent.click(screen.getByRole("button", { name: "ملاحظات صاحب برند" }));
    fireEvent.change(await screen.findByRole("textbox", { name: "متن ملاحظات" }), { target: { value: "نکته جدید" } });
    fireEvent.click(screen.getByRole("button", { name: "گفتگو با مغز" }));
    await waitFor(() => expect(screen.getByText("گفتگوی واقعی")).toBeVisible());
    fireEvent.click(screen.getByRole("button", { name: "ملاحظات صاحب برند" }));
    expect(await screen.findByRole("textbox", { name: "متن ملاحظات" })).toHaveValue("نکته جدید");
  });
  it("does not show Nazari's library for another brand", () => {
    render(<LocaleProvider locale="fa"><BrandWorld brandName="Bextudio" /></LocaleProvider>);
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByText(/هنوز تصویری/)).toBeVisible();
  });
  it("switches between eight locations and twelve character references", () => {
    render(<LocaleProvider locale="fa">{mediaFixture(<BrandWorld brandName="Nazari" />)}</LocaleProvider>);
    expect(screen.getAllByRole("img")).toHaveLength(9);
    fireEvent.click(screen.getByRole("button", { name: "شخصیت‌ها" }));
    expect(screen.getAllByRole("img")).toHaveLength(13);
  });
  it("keeps all supplied unique videos opt-in and private", () => {
    const { container } = render(<LocaleProvider locale="fa">{mediaFixture(<BrandVideoGallery brandName="Nazari" />)}</LocaleProvider>);
    const videos = container.querySelectorAll("video");
    expect(videos).toHaveLength(5);
    videos.forEach(video => {
      expect(video).toHaveAttribute("controls");
      expect(video).toHaveAttribute("preload", "none");
      expect(video).not.toHaveAttribute("autoplay");
      expect(video.querySelector("source")?.getAttribute("src")).toMatch(/^\/api\/brand-media\/library\//);
    });
  });
  it("does not render Nazari videos for another brand", () => {
    const { container } = render(<LocaleProvider locale="fa"><BrandVideoGallery brandName="Bextudio" /></LocaleProvider>);
    expect(container.querySelector("video")).toBeNull();
  });
  it("opens the reference-style central brain with real completion counts", () => {
    render(<LocaleProvider locale="fa"><BrandBrainHub data={data} workspace={{ access: data.access, brainReady: true, brainReadinessMessage: "", agents: [] }} /></LocaleProvider>);
    expect(screen.getByRole("link", { name: "ورود به مغز مرکزی برند" })).toHaveTextContent("2 / 3");
    expect(screen.getByRole("link", { name: "ملاحظات صاحب برند" })).toHaveAttribute("href", expect.stringContaining("#notes"));
  });
  it("opens numbered cells and moves to the next saved answer", () => {
    workspace();
    fireEvent.click(screen.getByRole("button", { name: /مؤلفه.*سؤال 0/ }));
    fireEvent.click(screen.getByRole("button", { name: "مؤلفهٔ بعدی" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("خلق لذت");
  });
  it("offers voice input while editing a draft answer inside the brain", () => {
    workspace();
    fireEvent.click(screen.getByRole("button", { name: /مؤلفه.*سؤال 0/ }));
    fireEvent.click(screen.getByText("تغییر پاسخ با دستور — گفتگو، صدا یا فایل"));
    expect(screen.getByRole("textbox")).toHaveValue("رنگ بنفش");
    expect(screen.getByRole("button", { name: /صوت|صدا|voice/i })).toBeVisible();
  });
  it("keeps submitted answers locked and offers a voice correction request", () => {
    render(<LocaleProvider locale="fa"><BrainKnowledgeWorkspace canEdit brandName="Nazari" data={{ ...data, session: { ...data.session, status: "SUBMITTED" } }} chat={null} ownerNote={null} /></LocaleProvider>);
    fireEvent.click(screen.getByRole("button", { name: /مؤلفه.*سؤال 0/ }));
    expect(screen.queryByRole("button", { name: "ویرایش با متن یا صدا" })).toBeNull();
    fireEvent.click(screen.getByText("تغییر پاسخ با دستور — گفتگو، صدا یا فایل"));
    expect(screen.getByRole("textbox")).toHaveValue("رنگ بنفش");
    expect(screen.getByRole("button", { name: /صوت|صدا|voice/i })).toBeVisible();
  });
});


it("moves to the next unanswered question after confirmed saving and tints the saved answer", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: "note", brandId: "test", status: "APPLIED", matches: [{ questionId: "q0", after: "آبی" }], reply: "ذخیره شد" }) }));
  const { container } = workspace();
  fireEvent.click(screen.getByRole("button", { name: /مؤلفه.*سؤال 0/ }));
  fireEvent.click(screen.getByText("تغییر پاسخ با دستور — گفتگو، صدا یا فایل"));
  fireEvent.change(screen.getByRole("textbox", { name: "پاسخ شما" }), { target: { value: "آبی" } });
  fireEvent.click(screen.getByRole("button", { name: "ارسال و اجرای دستور" }));
  await waitFor(() => expect(screen.getByRole("dialog")).toHaveTextContent("سؤال 2"));
  expect(screen.getByRole("textbox", { name: "پاسخ شما" })).toHaveValue("");
  expect(container.querySelector('.bw-chapter-cell.is-answered')).toHaveTextContent("آبی");
});

it.each(["UNMATCHED", "FAILED", "PENDING"])("keeps the question and draft when processing is %s", async status => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: "note", brandId: "test", status, matches: [], reply: "دوباره بررسی کنید" }) }));
  workspace();
  fireEvent.click(screen.getByRole("button", { name: /مؤلفه.*سؤال 2/ }));
  fireEvent.change(screen.getByRole("textbox", { name: "پاسخ شما" }), { target: { value: "پاسخ من" } });
  fireEvent.click(screen.getByRole("button", { name: "ارسال و اجرای دستور" }));
  await screen.findByText("دوباره بررسی کنید");
  expect(screen.getByRole("dialog")).toHaveTextContent("سؤال 2");
  expect(screen.getByRole("textbox", { name: "پاسخ شما" })).toHaveValue("پاسخ من");
});

it.each([false, true])("handles the last question when earlier unanswered questions exist: %s", async earlierEmpty => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: "note", brandId: "test", status: "APPLIED", matches: [{ questionId: "q2", after: "پاسخ نهایی" }], reply: "ذخیره شد" }) }));
  render(<LocaleProvider locale="fa"><BrainKnowledgeWorkspace canEdit brandName="Nazari" data={{ ...data, answers: { ...data.answers, q0: earlierEmpty ? "" : "بنفش" } }} chat={null} ownerNote={null} /></LocaleProvider>);
  fireEvent.click(screen.getByRole("button", { name: /مؤلفه.*سؤال 2/ }));
  fireEvent.change(screen.getByRole("textbox", { name: "پاسخ شما" }), { target: { value: "پاسخ نهایی" } });
  fireEvent.click(screen.getByRole("button", { name: "ارسال و اجرای دستور" }));
  if (earlierEmpty) {
    await waitFor(() => expect(screen.getByRole("dialog")).toHaveTextContent("سؤال 0"));
    expect(screen.getByRole("textbox", { name: "پاسخ شما" })).toHaveValue("");
  } else {
    await waitFor(() => expect(screen.getByRole("dialog").querySelector('[data-saved-answer]')).toHaveTextContent("پاسخ نهایی"));
    expect(screen.getByRole("dialog")).toHaveTextContent("سؤال 2");
  }
});
