import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { BrandQuestions } from "@/features/admin/brand-questions/BrandQuestions";
import { updateBrandQuestion } from "@/features/admin/brand-questions/actions";
import { requirePlatformOwner } from "@/features/auth/queries";
import { createAdminClient } from "@/lib/supabase/admin";

vi.mock("@/lib/i18n/locale-provider", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("@/features/auth/queries", () => ({ requirePlatformOwner: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/audit/logAudit", () => ({ logAudit: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

const id = "11111111-1111-4111-8111-111111111111";
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requirePlatformOwner).mockResolvedValue({ profile: { id: "admin", global_role: "PLATFORM_OWNER" } } as never);
});

it("lists all 95 questions and searches their text and guidance", () => {
  const { container } = render(<BrandQuestions sections={[{
    id: "section", title: "Audience", order_index: 1,
    questions: Array.from({ length: 95 }, (_, index) => ({
      id: String(index), section_id: "section", key: String(index),
      question_text: `Question ${index + 1}`, help_text: index === 94 ? "Unique guidance" : null, order_index: index,
    })),
  }]} />);
  expect(container.querySelectorAll("[data-brand-question]")).toHaveLength(95);
  fireEvent.change(screen.getByRole("textbox", { name: "brandQuestions.search" }), { target: { value: "Unique guidance" } });
  expect(container.querySelectorAll("[data-brand-question]")).toHaveLength(1);
  expect(screen.getByText("Question 95", { selector: "summary" })).toBeVisible();
});

function clientFixture(key: string) {
  const row = { id, key, question_text: "Original", help_text: null as string | null };
  const updates: unknown[] = [];
  const from = vi.fn(() => {
    let matchedId = "";
    let pattern = "";
    let patch: object | undefined;
    const query = {
      select: vi.fn(() => query),
      eq: vi.fn((_column: string, value: string) => { matchedId = value; return query; }),
      like: vi.fn((_column: string, value: string) => { pattern = value; return query; }),
      update: vi.fn((value: object) => { patch = value; return query; }),
      maybeSingle: vi.fn(async () => {
        if (matchedId !== row.id || pattern !== "SHARED_BRAND95_%" || !row.key.startsWith("SHARED_BRAND95_")) return { data: null, error: null };
        if (patch) { updates.push(patch); Object.assign(row, patch); }
        return { data: { ...row }, error: null };
      }),
    };
    return query;
  });
  vi.mocked(createAdminClient).mockReturnValue({ from } as never);
  return { row, updates };
}
function form() {
  const data = new FormData();
  data.set("id", id); data.set("question_text", "Updated"); data.set("help_text", "Guidance");
  return data;
}

it("saves shared-bank wording without changing question identity", async () => {
  const { row, updates } = clientFixture("SHARED_BRAND95_001");
  expect(await updateBrandQuestion({ status: "idle" }, form())).toEqual({ status: "saved" });
  expect(updates).toHaveLength(1);
  expect(row).toMatchObject({ id, key: "SHARED_BRAND95_001", question_text: "Updated", help_text: "Guidance" });
});

it("refuses to edit Nazari's original question even when its ID is submitted", async () => {
  const { row, updates } = clientFixture("NAZARI_BRAIN_202612_001");
  expect(await updateBrandQuestion({ status: "idle" }, form())).toEqual({ status: "error" });
  expect(updates).toHaveLength(0);
  expect(row.question_text).toBe("Original");
});

it("requires a platform owner before accessing the bank", async () => {
  vi.mocked(requirePlatformOwner).mockRejectedValue(new Error("Forbidden"));
  await expect(updateBrandQuestion({ status: "idle" }, form())).rejects.toThrow("Forbidden");
  expect(createAdminClient).not.toHaveBeenCalled();
});
