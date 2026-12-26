import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

function readRepoFile(...parts: string[]) {
  return fs.readFileSync(path.join(process.cwd(), ...parts), "utf8");
}

function listFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      return listFiles(fullPath);
    }

    return /\.(ts|tsx)$/.test(entry.name) ? [fullPath] : [];
  });
}

describe("Vercel readiness", () => {
  it("keeps Vercel settings compatible with server-rendered Next.js", () => {
    const vercelConfig = JSON.parse(readRepoFile("vercel.json")) as {
      regions?: string[];
    };
    const packageJson = JSON.parse(readRepoFile("package.json")) as {
      engines?: { node?: string };
    };
    const nextConfig = readRepoFile("next.config.ts");

    expect(vercelConfig.regions).toEqual(["fra1"]);
    expect(packageJson.engines?.node).toBe("22.x");
    expect(nextConfig).not.toMatch(/output\s*:\s*["']export["']/);
  });

  it("documents Vercel env and Supabase auth callback requirements", () => {
    const doc = readRepoFile("docs", "VERCEL_READINESS.md");

    expect(doc).toContain("NEXT_PUBLIC_SUPABASE_URL");
    expect(doc).toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(doc).toContain("APP_BASE_URL");
    expect(doc).toContain("ADMIN_BASE_URL");
    expect(doc).toContain(
      "https://app.bextudio.com/auth/v1/callback",
    );
    expect(doc).toContain("DATABASE_URL");
    expect(doc).toContain("/api/health");
  });

  it("does not directly dot-access server-only env keys in bundled app code", () => {
    const bundledDirs = ["app", "features", "lib"];
    const secretEnvPattern =
      /process\.env\.(SUPABASE_SERVICE_ROLE_KEY|OPENROUTER_API_KEY|RESEND_API_KEY)/;
    const matches = bundledDirs.flatMap((dir) =>
      listFiles(path.join(process.cwd(), dir))
        .filter(
          (filePath) =>
            filePath !==
            path.join(process.cwd(), "lib", "env", "runtime.ts"),
        )
        .filter((filePath) =>
          secretEnvPattern.test(fs.readFileSync(filePath, "utf8")),
        )
        .map((filePath) => path.relative(process.cwd(), filePath)),
    );

    expect(matches).toEqual([]);
  });
});
