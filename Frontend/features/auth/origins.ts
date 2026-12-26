import "server-only";

import { headers } from "next/headers";

import { tenantRootDomain, tenantSlugFromHost } from "@/features/tenant/host";

const localAppOrigin = "http://localhost:3000";
const localAppOrigins = new Set([
  localAppOrigin,
  "http://127.0.0.1:3000",
]);

function normalizeHttpOrigin(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  try {
    const url = new URL(value);

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }

    return url.origin;
  } catch {
    return null;
  }
}

function configuredAppOrigin() {
  return (
    normalizeHttpOrigin(process.env.APP_BASE_URL) ??
    normalizeHttpOrigin(process.env.URL) ??
    normalizeHttpOrigin(process.env.DEPLOY_PRIME_URL) ??
    normalizeHttpOrigin(process.env.DEPLOY_URL) ??
    localAppOrigin
  );
}

function trustedConfiguredOrigins() {
  const appOrigin = configuredAppOrigin();

  return Array.from(
    new Set(
      [
        appOrigin,
        ...(localAppOrigins.has(appOrigin) ? localAppOrigins : []),
        normalizeHttpOrigin(process.env.ADMIN_BASE_URL),
        normalizeHttpOrigin(process.env.URL),
        normalizeHttpOrigin(process.env.DEPLOY_PRIME_URL),
        normalizeHttpOrigin(process.env.DEPLOY_URL),
      ].filter((origin): origin is string => Boolean(origin)),
    ),
  );
}

export function resolveTrustedAppOrigin(
  requestOrigin: string | null | undefined,
) {
  const appOrigin = configuredAppOrigin();
  const normalizedRequestOrigin = normalizeHttpOrigin(requestOrigin);

  if (
    normalizedRequestOrigin &&
    (trustedConfiguredOrigins().includes(normalizedRequestOrigin) ||
      isBrandHostOrigin(normalizedRequestOrigin))
  ) {
    return normalizedRequestOrigin;
  }

  return appOrigin;
}

function isBrandHostOrigin(origin: string) {
  try {
    const url = new URL(origin);
    const slug = tenantSlugFromHost(url.host);
    if (!slug) return false;
    const root = tenantRootDomain();
    return (
      url.hostname === `${slug}.${root}` || url.hostname === `${slug}.localhost`
    );
  } catch {
    return false;
  }
}

/** Origin of this request, including a general or VIP brand subdomain. */
export function publicRequestOrigin(headerStore: {
  get(name: string): string | null;
}) {
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host") ?? "";
  const firstHost = host.split(",")[0]?.trim() ?? "";
  if (!firstHost) return configuredAppOrigin();
  const forwarded = headerStore.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const proto =
    forwarded === "http" || forwarded === "https"
      ? forwarded
      : firstHost.includes("localhost") || firstHost.startsWith("127.0.0.1")
        ? "http"
        : "https";
  return `${proto}://${firstHost}`;
}

export async function getTrustedRequestOrigin() {
  const headerStore = await headers();
  return resolveTrustedAppOrigin(headerStore.get("origin"));
}
