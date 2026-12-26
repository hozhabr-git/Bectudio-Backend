const RESERVED_LABELS = new Set([
  "www",
  "app",
  "admin",
  "api",
  "mail",
  "static",
  "cdn",
  "localhost",
]);

const TENANT_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function brandHostSlug(value: string) {
  return value
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[\u200c\u200f\u202a-\u202e]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}

export function isTenantSlug(value: string) {
  return value.length > 0 && value.length <= 63 && TENANT_SLUG.test(value);
}

function hostnameFromHostHeader(host: string | null | undefined) {
  const first = host?.split(",")[0]?.trim().toLowerCase() ?? "";
  if (!first) return "";
  if (first.startsWith("[")) {
    const end = first.indexOf("]");
    return end === -1 ? first : first.slice(1, end);
  }
  return first.replace(/:\d+$/, "");
}

export function tenantSlugFromHost(host: string | null | undefined) {
  const hostname = hostnameFromHostHeader(host);
  if (!hostname || hostname === "localhost" || hostname === "127.0.0.1") {
    return null;
  }

  const labels = hostname.split(".").filter(Boolean);
  if (labels.length < 2) return null;

  const candidate = labels[0];
  const localSubdomain = labels.length === 2 && labels[1] === "localhost";
  const publicSubdomain = labels.length >= 3;
  if (!localSubdomain && !publicSubdomain) return null;
  if (!candidate || RESERVED_LABELS.has(candidate) || !isTenantSlug(candidate)) {
    return null;
  }
  return candidate;
}

export function tenantRootDomain() {
  const configured =
    process.env.NEXT_PUBLIC_TENANT_ROOT_DOMAIN?.trim() ||
    process.env.TENANT_ROOT_DOMAIN?.trim() ||
    "bextudio.com";
  return configured.replace(/^\.+|\.+$/g, "").toLowerCase() || "bextudio.com";
}

export function tenantHostLabel(slug: string) {
  return `${slug}.${tenantRootDomain()}`;
}

export function filterMembershipsForTenant<T extends { brandName: string }>(
  memberships: T[],
  tenantSlug: string | null,
) {
  if (!tenantSlug) return memberships;
  return memberships.filter(
    (membership) => brandHostSlug(membership.brandName) === tenantSlug,
  );
}

/** Parent domain for the session cookie so a login works on every brand host. */
export function authCookieDomain(host: string | null | undefined) {
  const hostname = hostnameFromHostHeader(host);
  if (!hostname || hostname === "127.0.0.1") return undefined;
  const root = tenantRootDomain();
  if (hostname === root || hostname.endsWith(`.${root}`)) return `.${root}`;
  if (hostname === "localhost" || hostname.endsWith(".localhost")) {
    return ".localhost";
  }
  return undefined;
}

/**
 * Where a signed-in brand account should continue.
 * General and VIP brands both use `{slug}.{root}`.
 * Returns null when the browser is already on that host.
 */
export function brandLoginUrl({
  brandName,
  currentOrigin,
  nextPath,
}: {
  brandName: string | null | undefined;
  currentOrigin: string;
  nextPath: string;
}) {
  const slug = brandHostSlug(brandName ?? "");
  if (!isTenantSlug(slug)) return null;
  let current: URL;
  try {
    current = new URL(currentOrigin);
  } catch {
    return null;
  }
  if (tenantSlugFromHost(current.host) === slug) return null;

  const root = tenantRootDomain();
  const onLocalApp =
    current.hostname === "localhost" || current.hostname === "127.0.0.1";
  const onSharedApp =
    current.hostname === root || current.hostname === `app.${root}`;
  if (!onLocalApp && !onSharedApp) return null;

  const path = nextPath.startsWith("/") ? nextPath : `/${nextPath}`;
  const port = current.port ? `:${current.port}` : "";
  const host = onLocalApp
    ? `${slug}.localhost${port || ":3000"}`
    : `${slug}.${root}${port}`;
  return `${current.protocol}//${host}${path}`;
}
