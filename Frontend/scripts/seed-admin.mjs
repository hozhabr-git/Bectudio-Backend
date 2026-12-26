import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { createClient } from "@supabase/supabase-js";

function loadDotEnv(filePath) {
  let raw;
  try {
    raw = readFileSync(filePath, "utf8");
  } catch {
    return;
  }

  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match || process.env[match[1]]) continue;

    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[match[1]] = value;
  }
}

function requiredEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}

export function roleForEmail(email) {
  const localPart = email.split("@")[0]?.toLowerCase() ?? "";

  if (localPart.includes("owner") || localPart.includes("admin")) {
    return "PLATFORM_OWNER";
  }

  return "REGISTERED_USER";
}

export function fullNameForEmail(email) {
  const localPart = email.split("@")[0] ?? email;
  return localPart
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function parseSeedAccounts(raw) {
  const accounts = raw
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const separator = entry.indexOf("|");
      if (separator <= 0) {
        throw new Error(
          "SEED_LOGIN_ACCOUNTS entries must use email|password.",
        );
      }

      const email = entry.slice(0, separator).trim().toLowerCase();
      const password = entry.slice(separator + 1);
      if (!email.includes("@") || password.length < 8) {
        throw new Error(`Invalid seed account: ${email || entry}`);
      }

      return {
        email,
        password,
        fullName: fullNameForEmail(email),
        globalRole: roleForEmail(email),
      };
    });

  if (accounts.length === 0) {
    throw new Error("SEED_LOGIN_ACCOUNTS is empty.");
  }

  return accounts;
}

async function findAuthUser(admin, email) {
  let page = 1;
  const perPage = 200;

  while (true) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error) throw error;

    const match = data.users.find(
      (user) => user.email?.trim().toLowerCase() === email,
    );
    if (match) return match;
    if (data.users.length < perPage) return null;
    page += 1;
  }
}

async function upsertAccount(admin, url, anonKey, account) {
  let authUser = await findAuthUser(admin, account.email);
  if (authUser) {
    const { data, error } = await admin.auth.admin.updateUserById(authUser.id, {
      password: account.password,
      email_confirm: true,
      user_metadata: { full_name: account.fullName, test_account: true },
    });
    if (error) throw error;
    authUser = data.user;
    console.log(`[seed-admin] Updated ${account.email}`);
  } else {
    const { data, error } = await admin.auth.admin.createUser({
      email: account.email,
      password: account.password,
      email_confirm: true,
      user_metadata: { full_name: account.fullName, test_account: true },
    });
    if (error) throw error;
    authUser = data.user;
    console.log(`[seed-admin] Created ${account.email}`);
  }

  const { data: profile, error: profileError } = await admin
    .from("users_profile")
    .upsert(
      {
        auth_user_id: authUser.id,
        email: account.email,
        full_name: account.fullName,
        global_role: account.globalRole,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "auth_user_id" },
    )
    .select("id, global_role")
    .single();
  if (profileError) throw profileError;

  if (anonKey) {
    const anon = createClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const signIn = await anon.auth.signInWithPassword({
      email: account.email,
      password: account.password,
    });
    if (signIn.error) throw signIn.error;
    console.log(`[seed-admin] Password sign-in succeeded for ${account.email}`);
  }

  console.log(
    `[seed-admin] ${account.email} is ${profile.global_role} (profile ${profile.id})`,
  );
}

async function main() {
  const root = process.cwd();
  loadDotEnv(resolve(root, ".env"));
  loadDotEnv(resolve(root, "docker/.env"));

  const url = requiredEnv("NEXT_PUBLIC_SUPABASE_URL");
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    requiredEnv("SUPABASE_SECRET_KEY");
  const accounts = parseSeedAccounts(requiredEnv("SEED_LOGIN_ACCOUNTS"));

  const admin = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  for (const account of accounts) {
    await upsertAccount(admin, url, anonKey, account);
  }
}

const invokedDirectly =
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  main().catch((error) => {
    console.error(
      "[seed-admin] Failed:",
      error instanceof Error ? error.message : error,
    );
    process.exit(1);
  });
}
