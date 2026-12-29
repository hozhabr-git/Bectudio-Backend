import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { isStaleDeploymentError } from "@/lib/navigation/stale-deployment";

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("stale deployment", () => {
  it("recognizes failed framework chunks without treating every network error as a reload", () => {
    expect(isStaleDeploymentError({ name: "ChunkLoadError", message: "Failed to load chunk" })).toBe(true);
    expect(isStaleDeploymentError(new Error("Loading chunk 123 failed."))).toBe(true);
    expect(isStaleDeploymentError(new Error("Failed to load chunk /_next/static/chunks/app.js"))).toBe(true);
    expect(isStaleDeploymentError(new Error("Failed to load chunk from an uploaded file"))).toBe(false);
  });

  it("reloads only once across page loads and keeps the cooldown on an error page", async () => {
    const values = new Map<string, string>();
    const reload = vi.fn();
    vi.stubGlobal("window", {
      navigator: { onLine: true },
      location: { reload },
      sessionStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
        removeItem: (key: string) => values.delete(key),
      },
    });
    const now = vi.spyOn(Date, "now").mockReturnValue(100_000);
    vi.resetModules();
    let recovery = await import("@/lib/navigation/stale-deployment");
    expect(recovery.reloadOnceForStaleDeployment()).toBe(true);
    expect(recovery.reloadOnceForStaleDeployment()).toBe(false);
    vi.resetModules(); // Simulate the newly loaded document, with sessionStorage intact.
    recovery = await import("@/lib/navigation/stale-deployment");
    now.mockReturnValue(104_000);
    recovery.clearStaleDeploymentReload();
    expect(recovery.reloadOnceForStaleDeployment()).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
    now.mockReturnValue(161_000);
    recovery.clearStaleDeploymentReload();
    expect(recovery.reloadOnceForStaleDeployment()).toBe(true);
  });

  it("does not consume a reload attempt while offline or when storage is unavailable", async () => {
    const reload = vi.fn();
    const browser = {
      navigator: { onLine: false }, location: { reload },
      sessionStorage: { getItem: () => { throw new Error("Unavailable"); } },
    };
    vi.stubGlobal("window", browser);
    vi.resetModules();
    const recovery = await import("@/lib/navigation/stale-deployment");
    expect(recovery.reloadOnceForStaleDeployment()).toBe(false);
    browser.navigator.onLine = true;
    expect(recovery.reloadOnceForStaleDeployment()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
  it("recognizes a server action left behind by the previous publish", () => {
    expect(
      isStaleDeploymentError({
        name: "UnrecognizedActionError",
        message: 'Server Action "abc" was not found on the server.',
      }),
    ).toBe(true);
    expect(
      isStaleDeploymentError(
        new Error(
          "Failed to find Server Action. This request might be from an older or newer deployment.",
        ),
      ),
    ).toBe(true);
  });

  it("leaves ordinary failures on the error page", () => {
    expect(isStaleDeploymentError(new Error("Network request failed"))).toBe(
      false,
    );
    expect(isStaleDeploymentError(null)).toBe(false);
  });

  it("bakes a deployment id into the image and reads that same id at startup", () => {
    const dockerfile = readFileSync(
      join(process.cwd(), "docker/app/Dockerfile"),
      "utf8",
    );
    const entrypoint = readFileSync(
      join(process.cwd(), "docker/app/entrypoint.sh"),
      "utf8",
    );
    expect(dockerfile).toContain("ARG NEXT_DEPLOYMENT_ID");
    expect(dockerfile).toContain('printf \'%s\' "$id" > /tmp/next-deployment-id');
    expect(dockerfile).toContain(
      "COPY --from=build /tmp/next-deployment-id ./next-deployment-id",
    );
    expect(entrypoint).toContain("/app/next-deployment-id");
    expect(entrypoint).toContain("export NEXT_DEPLOYMENT_ID");
  });
});
