import "server-only";

import { cookies } from "next/headers";

import { ACCESS_COOKIE, backendFetch } from "@/lib/backend/api";
import type { ActivityEventInput, ActivityEventRecord } from "@/lib/activity-log/store";
import type { PaginationInput, PaginationState } from "@/lib/pagination";

type ActivityPage = {
  items: ActivityEventRecord[];
  pagination: {
    page: number;
    limit: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
};

async function token() {
  return (await cookies()).get(ACCESS_COOKIE)?.value ?? null;
}

export async function recordRemoteActivity(input: ActivityEventInput) {
  try {
    const access = await token();
    if (!access) return false;
    const result = await backendFetch("activity", {
      method: "POST",
      token: access,
      body: JSON.stringify(input),
    });
    return result.ok;
  } catch {
    return false;
  }
}

export async function listRemoteActivity({
  pagination,
  query = "",
  area = "",
}: {
  pagination?: PaginationInput;
  query?: string;
  area?: string;
}): Promise<{ events: ActivityEventRecord[]; pagination: PaginationState }> {
  const page = Number(Array.isArray(pagination?.page) ? pagination.page[0] : pagination?.page) || 1;
  const pageSize = Number(Array.isArray(pagination?.pageSize) ? pagination.pageSize[0] : pagination?.pageSize) || 25;
  const params = new URLSearchParams({
    page: String(page),
    limit: String(pageSize),
    sortOrder: "DESC",
  });
  if (query.trim()) params.set("search", query.trim());
  if (area.trim()) params.set("area", area.trim());
  const access = await token();
  const empty = {
    events: [] as ActivityEventRecord[],
    pagination: { page, pageSize, hasPreviousPage: page > 1, hasNextPage: false },
  };
  if (!access) return empty;
  const result = await backendFetch<ActivityPage>(`admin/activity?${params.toString()}`, { token: access });
  if (!result.ok || !result.data) return empty;
  return {
    events: result.data.items ?? [],
    pagination: {
      page: result.data.pagination.page,
      pageSize: result.data.pagination.limit,
      hasPreviousPage: result.data.pagination.hasPreviousPage,
      hasNextPage: result.data.pagination.hasNextPage,
    },
  };
}
