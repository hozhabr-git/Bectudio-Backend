import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { BrandOwnerNotes } from "@/features/admin/brand-brain-information/BrandOwnerNotes";
import { api } from "@/lib/api";
vi.mock("@/lib/i18n/locale-provider", () => ({ useI18n: () => ({ locale: "en" }) }));
vi.mock("@/lib/api", () => ({ api: vi.fn() }));
vi.mock("@/features/brand-owner-note/components/BrandOwnerNoteEditor", () => ({ BrandOwnerNoteEditor: ({ brandId, canEdit, initialNote }: { brandId: string; canEdit: boolean; initialNote: string }) => <div data-testid="note-editor">{brandId}:{String(canEdit)}:{initialNote}</div> }));
beforeEach(() => vi.clearAllMocks());
it("shows the legacy note and opens an empty editor/history scoped to the same brand", async () => {
  vi.mocked(api).mockResolvedValue({ ok: true, data: { brandId: "brand-a", note: "Original owner note", updatedAt: null }, status: 200 } as never);
  render(<BrandOwnerNotes brandId="brand-a" />);
  await screen.findByText("Original owner note");
  expect(api).toHaveBeenCalledWith("admin/brands/brand-a/owner-note");
  expect(screen.getByTestId("note-editor")).toHaveTextContent("brand-a:true:");
  expect(screen.getByTestId("note-editor")).not.toHaveTextContent("Original owner note");
});
it("does not display a legacy note returned for another brand", async () => {
  vi.mocked(api).mockResolvedValue({ ok: true, data: { brandId: "brand-b", note: "Private other-brand note", updatedAt: null }, status: 200 } as never);
  render(<BrandOwnerNotes brandId="brand-a" />);
  await screen.findByRole("alert");
  expect(screen.queryByText("Private other-brand note")).toBeNull();
});
