import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import sharp from "sharp";
import manifest from "@/app/manifest";
import { GET } from "@/app/pwa-icon/[size]/route";
import { PwaInstallButton } from "@/components/app/PwaInstallButton";

vi.mock("@/lib/i18n/locale-provider", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
afterEach(() => vi.unstubAllGlobals());

it("declares the installed app name and correctly sized logo icons", async () => {
  expect(manifest()).toMatchObject({ name: "bextudio", short_name: "bextudio", scope: "/", display: "standalone" });
  for (const size of [180, 192, 512]) {
    const response = await GET(new Request(`http://localhost/pwa-icon/${size}`), { params: Promise.resolve({ size: String(size) }) });
    expect(response.status).toBe(200);
    expect(await sharp(Buffer.from(await response.arrayBuffer())).metadata()).toMatchObject({ width: size, height: size, format: "png" });
  }
});

it("keeps installation clickable and shows instructions without a native prompt", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  render(<PwaInstallButton />);
  const button = screen.getByRole("button", { name: "pwa.download" });
  expect(button).toHaveClass("bg-primary");
  fireEvent.click(button);
  expect(screen.getByRole("status")).toHaveTextContent("pwa.browserHelp");
});

it("calls the native install prompt when available", async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  render(<PwaInstallButton />);
  const prompt = vi.fn().mockResolvedValue(undefined);
  const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt, userChoice: Promise.resolve({ outcome: "dismissed" }) });
  fireEvent(window, event);
  fireEvent.click(screen.getByRole("button", { name: "pwa.download" }));
  await waitFor(() => expect(prompt).toHaveBeenCalledOnce());
});
