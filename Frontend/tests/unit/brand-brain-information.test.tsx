import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { BrandBrainInformation } from "@/features/admin/brand-brain-information/BrandBrainInformation";
import type { AdminBrainData } from "@/features/admin/brand-brain-information/types";
vi.mock("@/lib/i18n/locale-provider", () => ({ useI18n: () => ({ locale: "en", dir: "ltr", t: (key: string) => key }) }));
vi.mock("@/features/brain-attachments/BrainAttachments", () => ({ BrainAttachments: ({ brandId, canEdit }: { brandId: string; canEdit: boolean }) => <div data-testid="attachments">{brandId}:{String(canEdit)}</div> }));
vi.mock("@/features/admin/brand-brain-information/BrandOwnerNotes", () => ({ BrandOwnerNotes: ({ brandId }: { brandId: string }) => <div data-testid="owner-notes">{brandId}</div> }));
const fetchMock = vi.fn();
const brand = { id: "11111111-1111-4111-8111-111111111111", name: "Example", industry: null };
const data: AdminBrainData = {
  session: { id: "session", brandId: brand.id, status: "DRAFT", completionPercent: 50 },
  sections: [{ id: "section", key: "section", title: "Identity", description: null, orderIndex: 1, isRequired: true,
    questions: ["Audience?", "Products?"].map((questionText, i) => ({ id: `q${i}`, key: `key${i}`, sectionId: "section", questionText, helpText: null, orderIndex: i, inputType: "textarea", isRequired: true, validationSchema: null })) }],
  answers: { q0: "Existing answer" },
};
beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock); });
it("shows unanswered questions too, filters answers, and opens the selected brand attachments", async () => {
  const { container } = render(<BrandBrainInformation brand={brand} data={data} />);
  expect(container.querySelectorAll("[data-brain-question]")).toHaveLength(2);
  fireEvent.change(screen.getByLabelText("Search questions and answers"), { target: { value: "Existing answer" } });
  expect(container.querySelectorAll("[data-brain-question]")).toHaveLength(1);
  fireEvent.change(screen.getByLabelText("Search questions and answers"), { target: { value: "" } });
  fireEvent.click(screen.getByRole("button", { name: "Unanswered only" }));
  expect(container.querySelector('[data-brain-question="q0"]')).toBeNull();
  expect(container.querySelector('[data-brain-question="q1"]')).not.toBeNull();
  await userEvent.click(screen.getByRole("tab", { name: "Attachments & assets" }));
  expect(screen.getByTestId("attachments")).toHaveTextContent(`${brand.id}:true`);
  expect(fetchMock).not.toHaveBeenCalled();
});
it("saves only the selected brand answer and sends the previous text for conflict detection", async () => {
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({ saved: true }) });
  const { container } = render(<BrandBrainInformation brand={brand} data={data} />);
  fireEvent.click(container.querySelector('[data-brain-question="q0"] summary')!);
  fireEvent.click(screen.getAllByRole("button", { name: "Edit answer" })[0]);
  fireEvent.change(screen.getByLabelText("Brand answer"), { target: { value: "New answer" } });
  fireEvent.click(screen.getByRole("button", { name: "Save answer" }));
  await screen.findByText("This brand's answer was saved.");
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ brandId: brand.id, questionId: "q0", value: "New answer", expectedText: "Existing answer" });
  expect(container.querySelector('[data-brain-question="q0"]')).toHaveTextContent("New answer");
});
it("retains the editor and draft on a concurrent-update conflict", async () => {
  fetchMock.mockResolvedValue({ ok: false, json: async () => ({ message: "Answer changed elsewhere. Reload." }) });
  const { container } = render(<BrandBrainInformation brand={brand} data={data} />);
  fireEvent.click(container.querySelector('[data-brain-question="q0"] summary')!);
  fireEvent.click(screen.getAllByRole("button", { name: "Edit answer" })[0]);
  fireEvent.change(screen.getByLabelText("Brand answer"), { target: { value: "Unsaved draft" } });
  fireEvent.click(screen.getByRole("button", { name: "Save answer" }));
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Answer changed elsewhere"));
  expect(screen.getByLabelText("Brand answer")).toHaveValue("Unsaved draft");
});

it("switches section tabs, retains an unsaved draft, and finds results in another section", async () => {
  const sections = [...data.sections, { ...data.sections[0], id: "market", key: "market", title: "Market", questions: [{ ...data.sections[0].questions[0], id: "market-q", sectionId: "market", questionText: "Market position?" }] }];
  const { container } = render(<BrandBrainInformation brand={brand} data={{ ...data, sections }} />);
  expect(container.querySelector('[data-brain-section="section"]')).toBeVisible();
  expect(container.querySelector('[data-brain-section="market"]')).not.toBeVisible();
  fireEvent.click(container.querySelector('[data-brain-question="q0"] summary')!);
  fireEvent.click(screen.getAllByRole("button", { name: "Edit answer" })[0]);
  fireEvent.change(screen.getByLabelText("Brand answer"), { target: { value: "Unsaved draft" } });
  await userEvent.click(screen.getByRole("tab", { name: /Market/ }));
  expect(container.querySelector('[data-brain-section="market"]')).toBeVisible();
  expect(container.querySelector('[data-brain-section="section"]')).not.toBeVisible();
  await userEvent.click(screen.getByRole("tab", { name: /Identity/ }));
  expect(screen.getByLabelText("Brand answer")).toHaveValue("Unsaved draft");
  fireEvent.change(screen.getByLabelText("Search questions and answers"), { target: { value: "Market position" } });
  expect(screen.getByRole("tab", { name: /Market/ })).toHaveAttribute("aria-selected", "true");
  expect(screen.getByRole("tab", { name: /Identity/ })).toBeDisabled();
  expect(fetchMock).not.toHaveBeenCalled();
});


it("places the brand-scoped owner notes tab immediately after attachments", async () => {
  render(<BrandBrainInformation brand={brand} data={data} />);
  const tabs = screen.getAllByRole("tab");
  const attachmentIndex = tabs.findIndex(tab => tab.textContent === "Attachments & assets");
  expect(tabs[attachmentIndex + 1]).toHaveTextContent("Brand Owner Notes");
  await userEvent.click(screen.getByRole("tab", { name: "Brand Owner Notes" }));
  expect(screen.getByTestId("owner-notes")).toHaveTextContent(brand.id);
});

it("refreshes answers after owner-note updates but preserves the edit conflict baseline", async () => {
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({ saved: true }) });
  const { container, rerender } = render(<BrandBrainInformation brand={brand} data={data} />);
  fireEvent.click(container.querySelector('[data-brain-question="q0"] summary')!);
  fireEvent.click(screen.getAllByRole("button", { name: "Edit answer" })[0]);
  fireEvent.change(screen.getByLabelText("Brand answer"), { target: { value: "Unsaved draft" } });
  rerender(<BrandBrainInformation brand={brand} data={{ ...data, answers: { q0: "Changed by owner note" } }} />);
  fireEvent.click(screen.getByRole("button", { name: "Save answer" }));
  await screen.findByText("This brand's answer was saved.");
  expect(JSON.parse(fetchMock.mock.calls[0][1].body).expectedText).toBe("Existing answer");
});

it("places API keys beside owner notes and opens the brand guest setting", async () => {
  render(<BrandBrainInformation brand={brand} data={data} providers={[]} />);
  const tabs = screen.getAllByRole("tab");
  const ownerIndex = tabs.findIndex(tab => tab.textContent === "Brand Owner Notes");
  expect(tabs[ownerIndex + 1]).toHaveTextContent("Brand API keys");
  await userEvent.click(screen.getByRole("tab", { name: "Brand API keys" }));
  expect(screen.getByRole("checkbox", { name: "Guest brand" })).not.toBeChecked();
});
it("opens the API keys tab from a direct link", () => {
  render(<BrandBrainInformation brand={brand} data={data} isGuest initialTab="api-keys" />);
  expect(screen.getByRole("tab", { name: "Brand API keys" })).toHaveAttribute("aria-selected", "true");
  expect(screen.getByRole("checkbox", { name: "Guest brand" })).toBeChecked();
});
