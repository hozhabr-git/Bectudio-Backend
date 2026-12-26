import { afterEach, describe, expect, it } from "vitest";

import { getPublicSupabaseEnv, getSupabaseAdminEnv } from "@/lib/supabase/env";

const originalEnv = {
  url: process.env.NEXT_PUBLIC_SUPABASE_URL,
  anon: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  service: process.env.SUPABASE_SERVICE_ROLE_KEY,
};

function legacyKey(projectRef: string, role: string) {
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");

  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({
    ref: projectRef,
    role,
  })}.signature`;
}

afterEach(() => {
  const restore = (name: string, value: string | undefined) => {
    if (value === undefined) {
      delete process.env[name];
    } else {
      process.env[name] = value;
    }
  };

  restore("NEXT_PUBLIC_SUPABASE_URL", originalEnv.url);
  restore("NEXT_PUBLIC_SUPABASE_ANON_KEY", originalEnv.anon);
  restore("SUPABASE_SERVICE_ROLE_KEY", originalEnv.service);
});

describe("Supabase project binding", () => {
  it("accepts the Supabase URL and matching keys from the environment", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://projectrefexample1.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = legacyKey(
      "projectrefexample1",
      "anon",
    );
    process.env.SUPABASE_SERVICE_ROLE_KEY = legacyKey(
      "projectrefexample1",
      "service_role",
    );

    expect(getPublicSupabaseEnv().supabaseUrl).toBe(
      "https://projectrefexample1.supabase.co",
    );
    expect(getSupabaseAdminEnv().serviceRoleKey).toBeTruthy();
  });

  it("accepts the local Supabase API without the hosted project ref", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = legacyKey("local", "anon");
    process.env.SUPABASE_SERVICE_ROLE_KEY = legacyKey(
      "local",
      "service_role",
    );

    expect(getPublicSupabaseEnv()).toEqual({
      supabaseUrl: "http://127.0.0.1:54321",
      supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    });
    expect(getSupabaseAdminEnv().supabaseUrl).toBe("http://127.0.0.1:54321");
  });

  it("rejects a legacy key from another Supabase project", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL =
      "https://projectrefexample1.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = legacyKey(
      "wrongprojectref00000",
      "anon",
    );

    expect(() => getPublicSupabaseEnv()).toThrow(
      "Supabase key belongs to a different project.",
    );
  });
});
