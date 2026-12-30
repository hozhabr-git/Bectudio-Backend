import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { installBootstrap } from "@/lib/pwa-install";
import sharp from "sharp";
import { readFileSync } from "node:fs";
import manifest from "@/app/manifest";
import { GET } from "@/app/pwa-icon/[size]/route";
import { PwaInstallButton } from "@/components/app/PwaInstallButton";
import { AuthShell } from "@/features/auth/components/AuthShell";

vi.mock("@/lib/i18n/locale-provider", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("@/components/app/LanguageSwitcher", () => ({ LanguageSwitcher: () => null }));
afterEach(() => vi.unstubAllGlobals());
beforeAll(() => window.eval(installBootstrap));
beforeEach(() => {
  Object.assign(window.__bextudioInstall!, { prompt: null, installed: false, pending: false });
});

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
  const button = screen.getByRole("button", { name: "pwa.download bextudio" });
  expect(button).toHaveClass("bg-primary/10", "backdrop-blur-xl");
  expect(button).toHaveClass("w-full", "min-h-12");
  expect(button.parentElement).not.toHaveClass("md:hidden");
  fireEvent.click(button);
  expect(screen.getByRole("status")).toHaveTextContent("pwa.browserHelp");
});

it("keeps the button visible with installed status after installation", async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  render(<PwaInstallButton />);
  fireEvent(window, new Event("appinstalled"));
  expect(screen.getByRole("button", { name: "pwa.installed bextudio" })).toBeDisabled();
});

it("shows iPhone installation instructions when no native prompt is available", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("navigator", { userAgent: "iPhone", platform: "iPhone", maxTouchPoints: 5 });
  render(<PwaInstallButton />);
  fireEvent.click(screen.getByRole("button", { name: "pwa.download bextudio" }));
  expect(screen.getByRole("status")).toHaveTextContent("pwa.iosHelp");
  fireEvent.click(screen.getByRole("button", { name: "pwa.close" }));
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

it("keeps installed status visible in standalone mode", async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  render(<PwaInstallButton />);
  await waitFor(() => expect(screen.getByRole("button", { name: "pwa.installed bextudio" })).toBeDisabled());
});

it("calls the native install prompt when available", async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  render(<PwaInstallButton />);
  const prompt = vi.fn().mockResolvedValue(undefined);
  const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt, userChoice: Promise.resolve({ outcome: "dismissed" }) });
  fireEvent(window, event);
  fireEvent.click(screen.getByRole("button", { name: "pwa.download bextudio" }));
  await waitFor(() => expect(prompt).toHaveBeenCalledOnce());
});

it("retains a prompt received before the button mounts", async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const prompt = vi.fn().mockResolvedValue(undefined);
  fireEvent(window, Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
    prompt, userChoice: Promise.resolve({ outcome: "dismissed" }),
  }));
  render(<PwaInstallButton />);
  fireEvent.click(screen.getByRole("button", { name: "pwa.download bextudio" }));
  await waitFor(() => expect(prompt).toHaveBeenCalledOnce());
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

it("shares a single-use prompt with buttons mounted later and clears stale instructions", async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const first = render(<PwaInstallButton />);
  fireEvent.click(screen.getByRole("button", { name: "pwa.download bextudio" }));
  const prompt = vi.fn().mockResolvedValue(undefined);
  fireEvent(window, Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
    prompt, userChoice: Promise.resolve({ outcome: "dismissed" }),
  }));
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  first.unmount();
  render(<><PwaInstallButton /><PwaInstallButton /></>);
  const buttons = screen.getAllByRole("button", { name: "pwa.download bextudio" });
  fireEvent.click(buttons[0]);
  fireEvent.click(buttons[1]);
  await waitFor(() => expect(buttons[0]).not.toBeDisabled());
  fireEvent.click(buttons[1]);
  expect(prompt).toHaveBeenCalledOnce();
});

it("places the mobile banner before every page and the desktop control in the navbar", () => {
  const layout = readFileSync("app/layout.tsx", "utf8");
  const navbar = readFileSync("components/app/AppNavbar.tsx", "utf8");
  expect(layout).toMatch(/data-pwa-install-banner[\s\S]*<PwaInstallButton \/>[\s\S]*\{children\}/);
  const header = layout.match(/<header[\s\S]*?<\/header>/)?.[0];
  expect(header).toBeTruthy();
  expect(header).not.toMatch(/\b(sticky|fixed)\b/);
  expect(header).toContain("md:hidden");
  expect(navbar).toContain('className="hidden shrink-0 md:flex"><PwaInstallButton />');
});

it("offers installation above the login form without an authenticated session", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const { container } = render(<AuthShell><form aria-label="Login">Login</form></AuthShell>);
  const header = container.querySelector("[data-pwa-auth-banner]");
  expect(header).toHaveClass("hidden", "md:flex");
  expect(header?.nextElementSibling).toBe(screen.getByRole("main"));
  expect(header).not.toHaveClass("fixed", "sticky");
  fireEvent.click(screen.getByRole("button", { name: "pwa.download bextudio" }));
  expect(screen.getByRole("status")).toHaveTextContent("pwa.browserHelp");
});
