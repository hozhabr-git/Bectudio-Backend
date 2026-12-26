import { readRuntimeEnv } from "@/lib/env/runtime";

function isPlaceholder(value: string) {
  return value.toLowerCase().includes("placeholder");
}

function isLocalSupabaseUrl(value: string) {
  try {
    const url = new URL(value);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      (url.hostname === "127.0.0.1" || url.hostname === "localhost")
    );
  } catch {
    return false;
  }
}

function getProjectRefFromUrl(value: string) {
  try {
    const url = new URL(value);
    const [projectRef, ...domainParts] = url.hostname.split(".");

    if (
      url.protocol !== "https:" ||
      domainParts.join(".") !== "supabase.co" ||
      !projectRef
    ) {
      return null;
    }

    return projectRef;
  } catch {
    return null;
  }
}

function getLegacyKeyProjectRef(key: string) {
  const payload = key.split(".")[1];
  if (!payload) return null;

  try {
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(
      normalized.length + ((4 - (normalized.length % 4)) % 4),
      "=",
    );
    const claims = JSON.parse(atob(padded)) as { ref?: unknown };
    return typeof claims.ref === "string" ? claims.ref : null;
  } catch {
    return null;
  }
}

function assertProjectBinding(supabaseUrl: string, key: string) {
  if (isLocalSupabaseUrl(supabaseUrl)) {
    return;
  }

  const urlProjectRef = getProjectRefFromUrl(supabaseUrl);
  const keyProjectRef = getLegacyKeyProjectRef(key);

  if (urlProjectRef && keyProjectRef && keyProjectRef !== urlProjectRef) {
    throw new Error("Supabase key belongs to a different project.");
  }
}

function getPublicSupabaseKey() {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()
  );
}

function getSupabaseAdminKey() {
  return (
    readRuntimeEnv("SUPABASE_SERVICE_ROLE_KEY")?.trim() ||
    readRuntimeEnv("SUPABASE_SECRET_KEY")?.trim()
  );
}

export function hasPublicSupabaseEnv() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnonKey = getPublicSupabaseKey();

  return Boolean(
    supabaseUrl &&
      supabaseAnonKey &&
      !isPlaceholder(supabaseUrl) &&
      !isPlaceholder(supabaseAnonKey),
  );
}

export function getPublicSupabaseEnv() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnonKey = getPublicSupabaseKey();

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Missing public Supabase environment variables.");
  }

  assertProjectBinding(supabaseUrl, supabaseAnonKey);

  return { supabaseUrl, supabaseAnonKey };
}

export function getSupabaseAdminEnv() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = getSupabaseAdminKey();

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Missing Supabase admin environment variables.");
  }

  assertProjectBinding(supabaseUrl, serviceRoleKey);

  return { supabaseUrl, serviceRoleKey };
}
