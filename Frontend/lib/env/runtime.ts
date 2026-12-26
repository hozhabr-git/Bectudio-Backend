import { DomainError } from "@/lib/errors";

export function readRuntimeEnv(name: string) {
  return process.env[name];
}

export function readTrimmedRuntimeEnv(name: string) {
  return readRuntimeEnv(name)?.trim() ?? "";
}

export function requireRuntimeEnv(names: readonly string[], label: string): string {
  const value = names.map((name) => readTrimmedRuntimeEnv(name)).find(Boolean) ?? "";
  if (!value) {
    throw new DomainError("provider_config", `${label} must be set.`);
  }
  return value;
}

export function requireRuntimeChoice<T extends string>(
  names: readonly string[],
  allowed: readonly T[],
  label: string,
): T {
  const raw = names.map((name) => readTrimmedRuntimeEnv(name)).find(Boolean) ?? "";
  const match = allowed.find((item) => item.toLowerCase() === raw.toLowerCase());
  if (!match) {
    throw new DomainError(
      "provider_config",
      `${label} must be one of: ${allowed.join(", ")}.`,
    );
  }
  return match;
}
