import "server-only";

import { cache } from "react";
import { headers } from "next/headers";

import { isTenantSlug, tenantSlugFromHost } from "@/features/tenant/host";

export const readRequestTenantSlug = cache(async () => {
  try {
    const headerList = await headers();
    const marked = headerList.get("x-tenant-slug")?.trim().toLowerCase() ?? "";
    if (isTenantSlug(marked)) return marked;
    return tenantSlugFromHost(
      headerList.get("x-forwarded-host") ?? headerList.get("host"),
    );
  } catch {
    return null;
  }
});
