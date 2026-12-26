import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { readTrimmedRuntimeEnv } from "@/lib/env/runtime";
import { DomainError } from "@/lib/errors";

export const HIGGSFIELD_MCP_AUTH_MESSAGE =
  "Higgsfield MCP authorization failed. Set HF_MCP_ACCESS_TOKEN, or run higgsfield auth login so ~/.config/higgsfield/credentials.json has a current access token.";

const TOKEN_SKEW_MS = 60_000;

type StoredCredentials = {
  access_token?: string;
  refresh_token?: string;
  expires_at?: number;
  token_type?: string;
  [key: string]: unknown;
};

type RefreshedToken = {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  token_type?: string;
};

export async function resolveHiggsfieldMcpAccessToken(
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const fromEnv = readTrimmedRuntimeEnv("HF_MCP_ACCESS_TOKEN");
  if (fromEnv) return fromEnv;

  const credentialsPath = higgsfieldMcpCredentialsPath();
  if (!credentialsPath) {
    throw new DomainError("higgsfield_mcp", HIGGSFIELD_MCP_AUTH_MESSAGE);
  }

  const stored = readStoredCredentials(credentialsPath);
  if (stored && accessTokenIsCurrent(stored)) {
    return stored.access_token!.trim();
  }

  const refreshToken = stored?.refresh_token?.trim() ?? "";
  if (refreshToken) {
    const refreshed = await refreshHiggsfieldMcpToken(refreshToken, fetchImpl);
    if (refreshed) {
      persistStoredCredentials(credentialsPath, stored ?? {}, refreshed);
      return refreshed.access_token;
    }
  }

  throw new DomainError("higgsfield_mcp", HIGGSFIELD_MCP_AUTH_MESSAGE);
}

const HIGGSFIELD_CLI_CLIENT_ID = "sRGCQJvvJkPrrtRj";

export function higgsfieldMcpCredentialCandidates(options?: {
  env?: NodeJS.ProcessEnv;
  homedir?: string;
  cwd?: string;
  homeForUser?: (user: string) => string;
}): string[] {
  const env = options?.env ?? process.env;
  const override = env.HF_MCP_CREDENTIALS_PATH?.trim();
  if (override) return [override];

  const homes = new Set<string>();
  const addHome = (home: string | undefined) => {
    const trimmed = home?.trim();
    if (trimmed) homes.add(path.resolve(trimmed));
  };
  addHome(options?.homedir ?? os.homedir());
  addHome(env.HOME);
  const sudoUser = env.SUDO_USER?.trim();
  if (sudoUser && sudoUser !== "root") {
    addHome((options?.homeForUser ?? homeDirectoryForUser)(sudoUser));
  }
  const cwd = options?.cwd ?? process.cwd();
  const workspaceHome = /^(?:\/home|\/Users)\/[^/]+/.exec(cwd)?.[0];
  addHome(workspaceHome);

  return [...homes].map((home) =>
    path.join(home, ".config", "higgsfield", "credentials.json"),
  );
}

function higgsfieldMcpCredentialsPath(): string {
  if (process.env.VITEST && !readTrimmedRuntimeEnv("HF_MCP_CREDENTIALS_PATH")) {
    return "";
  }
  const candidates = higgsfieldMcpCredentialCandidates();
  return candidates.find((file) => fs.existsSync(file)) ?? "";
}

function homeDirectoryForUser(user: string): string {
  try {
    const entry = fs
      .readFileSync("/etc/passwd", "utf8")
      .split(/\n/)
      .find((line) => line.startsWith(`${user}:`));
    return entry?.split(":")[5] ?? "";
  } catch {
    return "";
  }
}

function readStoredCredentials(filePath: string): StoredCredentials | null {
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    return parsed as StoredCredentials;
  } catch {
    return null;
  }
}

function accessTokenIsCurrent(credentials: StoredCredentials, now = Date.now()): boolean {
  const token = credentials.access_token?.trim() ?? "";
  if (!token) return false;
  if (typeof credentials.expires_at !== "number" || !Number.isFinite(credentials.expires_at)) {
    return true;
  }
  const expiresMs =
    credentials.expires_at > 1e12 ? credentials.expires_at : credentials.expires_at * 1000;
  return expiresMs - TOKEN_SKEW_MS > now;
}

async function refreshHiggsfieldMcpToken(
  refreshToken: string,
  fetchImpl: typeof fetch,
): Promise<RefreshedToken | null> {
  const attempts = [
    request("https://clerk.higgsfield.ai/oauth/token", refreshToken, "form", {
      client_id: HIGGSFIELD_CLI_CLIENT_ID,
    }),
    request("https://mcp.higgsfield.ai/oauth2/token", refreshToken, "form", {
      client_id: HIGGSFIELD_CLI_CLIENT_ID,
    }),
    request("https://fnf-device-auth.higgsfield.ai/refresh", refreshToken, "json"),
  ];

  for (const attempt of attempts) {
    const refreshed = await requestRefresh(attempt, fetchImpl);
    if (refreshed) return refreshed;
  }
  return null;
}

function request(
  url: string,
  refreshToken: string,
  encoding: "form" | "json",
  extra: Record<string, string> = {},
): { url: string; init: RequestInit } {
  if (encoding === "json") {
    return {
      url,
      init: {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ refresh_token: refreshToken }),
      },
    };
  }
  return {
    url,
    init: {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
        ...extra,
      }),
    },
  };
}

async function requestRefresh(
  attempt: { url: string; init: RequestInit },
  fetchImpl: typeof fetch,
): Promise<RefreshedToken | null> {
  try {
    const response = await fetchImpl(attempt.url, {
      ...attempt.init,
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as {
      access_token?: unknown;
      refresh_token?: unknown;
      expires_in?: unknown;
      token_type?: unknown;
    };
    const accessToken =
      typeof payload.access_token === "string" ? payload.access_token.trim() : "";
    if (!accessToken) return null;
    return {
      access_token: accessToken,
      refresh_token:
        typeof payload.refresh_token === "string" ? payload.refresh_token : undefined,
      expires_in: typeof payload.expires_in === "number" ? payload.expires_in : undefined,
      token_type: typeof payload.token_type === "string" ? payload.token_type : undefined,
    };
  } catch {
    return null;
  }
}

function persistStoredCredentials(
  filePath: string,
  current: StoredCredentials,
  refreshed: RefreshedToken,
) {
  const expiresAt =
    typeof refreshed.expires_in === "number"
      ? Math.floor(Date.now() / 1000) + refreshed.expires_in
      : current.expires_at;
  const updated: StoredCredentials = {
    ...current,
    access_token: refreshed.access_token,
    refresh_token: refreshed.refresh_token || current.refresh_token,
    token_type: refreshed.token_type || current.token_type || "bearer",
    expires_at: expiresAt,
  };
  try {
    const temporary = `${filePath}.${process.pid}.tmp`;
    fs.writeFileSync(temporary, `${JSON.stringify(updated, null, 2)}\n`, { mode: 0o600 });
    fs.renameSync(temporary, filePath);
  } catch {
    // The request can still use the refreshed token if the credentials file is locked.
  }
}
