import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
const save = vi.hoisted(() => vi.fn());
vi.mock("@/features/admin/agent-access/actions", () => ({ setBrandStudioVisibility: save }));
vi.mock("@/lib/i18n/locale-provider", () => ({ useI18n: () => ({ locale: "en" }) }));
import { BrandStudioManager } from "@/features/admin/agent-access/BrandStudioManager";
const studios = [{ key: "SERVICE_ARCHITECTURE", name: "Architecture", fa: "معماری", kind: "studio" }, { key: "IMAGE_GENERATOR", name: "Graphic designer", fa: "طراح گرافیک", kind: "studio" }];
beforeEach(() => save.mockReset());
describe("brand studio visibility switches", () => {
  it("starts all studios hidden, saves show/hide, and preserves other studios", async () => {
    save.mockResolvedValue({ error: null });
    render(<BrandStudioManager brandId="nazari" studios={studios} visibility={{}} />);
    const button = screen.getByRole("button", { name: "Visibility: Architecture" });
    expect(button).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(button);
    await waitFor(() => expect(button).toHaveAttribute("aria-pressed", "true"));
    expect(save).toHaveBeenLastCalledWith({ brandId: "nazari", key: "SERVICE_ARCHITECTURE", visible: true });
    fireEvent.click(button);
    await waitFor(() => expect(button).toHaveAttribute("aria-pressed", "false"));
    expect(save).toHaveBeenLastCalledWith({ brandId: "nazari", key: "SERVICE_ARCHITECTURE", visible: false });
    expect(screen.getByRole("button", { name: "Visibility: Graphic designer" })).toHaveAttribute("aria-pressed", "false");
  });
  it("shows a failed save without changing the displayed visibility", async () => {
    save.mockResolvedValue({ error: "Could not save" });
    render(<BrandStudioManager brandId="nazari" studios={studios} visibility={{}} />);
    const button = screen.getByRole("button", { name: "Visibility: Architecture" });
    fireEvent.click(button);
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not save");
    expect(button).toHaveAttribute("aria-pressed", "false");
  });
});
