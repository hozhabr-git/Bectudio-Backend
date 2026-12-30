import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
vi.mock("@/lib/i18n/locale-provider", () => ({ useI18n: () => ({ locale: "fa", dir: "rtl" }) }));
import { BrandProviderKeys } from "@/features/provider-settings/BrandProviderKeys";
import { ProviderAvailability } from "@/features/provider-settings/ProviderAvailability";
const fetchMock = vi.fn();
const provider = { id: "OPENAI" as const, name: "OpenAI", enabled: true, configured: false, updatedAt: null };
beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock); });
it("submits a key to its brand and clears the password field after saving", async () => {
  fetchMock.mockResolvedValue({ ok: true });
  render(<BrandProviderKeys brandId="brand-a" brandName="Brand A" providers={[provider]} />);
  const input = screen.getByLabelText("کلید API");
  expect(input).toHaveAttribute("type", "password");
  fireEvent.change(input, { target: { value: "test-key-example" } });
  fireEvent.click(screen.getByRole("button", { name: "ذخیرهٔ کلید" }));
  await waitFor(() => expect(input).toHaveValue(""));
  expect(fetchMock).toHaveBeenCalledWith("/api/settings/brands/brand-a/keys/OPENAI", expect.objectContaining({ method: "PUT", body: JSON.stringify({ apiKey: "test-key-example" }) }));
  expect(screen.getByText("کلید ذخیره شده")).toBeVisible();
});
it("confirms removal and sends no secret in the delete request", async () => {
  fetchMock.mockResolvedValue({ ok: true });
  render(<BrandProviderKeys brandId="brand-a" brandName="Brand A" providers={[{ ...provider, configured: true }]} />);
  fireEvent.click(screen.getByRole("button", { name: "حذف کلید" }));
  expect(fetchMock).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "تأیید حذف" }));
  expect(await screen.findByText("کلید حذف شد.")).toBeVisible();
  expect(fetchMock.mock.calls[0][1].body).toBeUndefined();
  expect(screen.getByText("بدون کلید")).toBeVisible();
});
it("disables replacement but retains removal for a disabled provider", () => {
  render(<BrandProviderKeys brandId="brand-a" brandName="Brand A" providers={[{ ...provider, enabled: false, configured: true }]} />);
  expect(screen.getByLabelText("جایگزینی کلید")).toBeDisabled();
  expect(screen.getByRole("button", { name: "حذف کلید" })).toBeEnabled();
});
it("retains the input and never displays upstream errors on failure", async () => {
  fetchMock.mockResolvedValue({ ok: false });
  render(<BrandProviderKeys brandId="brand-a" brandName="Brand A" providers={[provider]} />);
  const input = screen.getByLabelText("کلید API");
  fireEvent.change(input, { target: { value: "test-key-example" } });
  fireEvent.click(screen.getByRole("button", { name: "ذخیرهٔ کلید" }));
  expect(await screen.findByRole("alert")).not.toHaveTextContent("test-key-example");
  expect(input).toHaveValue("test-key-example");
});
it("only changes provider availability after the admin save succeeds", async () => {
  fetchMock.mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({ ok: true });
  render(<ProviderAvailability providers={[provider]} />);
  const toggle = screen.getByRole("switch", { name: "OpenAI" });
  fireEvent.click(toggle);
  await screen.findByRole("alert");
  expect(toggle).toBeChecked();
  fireEvent.click(toggle);
  await waitFor(() => expect(toggle).not.toBeChecked());
});

it("only changes guest status after a successful admin save", async () => {
  fetchMock.mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({ ok: true });
  render(<BrandProviderKeys brandId="brand-a" brandName="Brand A" providers={[provider]} canManageGuest />);
  const checkbox = screen.getByRole("checkbox", { name: "برند مهمان" });
  fireEvent.click(checkbox);
  await screen.findByRole("alert");
  expect(checkbox).not.toBeChecked();
  fireEvent.click(checkbox);
  await waitFor(() => expect(checkbox).toBeChecked());
  expect(fetchMock).toHaveBeenLastCalledWith("/api/settings/brands/brand-a/guest", expect.objectContaining({ method: "PATCH", body: JSON.stringify({ isGuest: true }) }));
  expect(screen.getByText(/منبع کلید: کلیدهای سرور/)).toBeVisible();
});
it("shows guest status to the client without allowing self-selection", () => {
  render(<BrandProviderKeys brandId="brand-a" brandName="Brand A" providers={[provider]} isGuest />);
  expect(screen.queryByRole("checkbox", { name: "برند مهمان" })).not.toBeInTheDocument();
  expect(screen.getByText(/منبع کلید: کلیدهای سرور/)).toBeVisible();
});
