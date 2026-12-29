import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { ACCESS_COOKIE, backendFetch } from "@/lib/backend/api";
import type { StudioVisibility } from "./studio-visibility";

export const getStudioVisibility = cache(async (brandId: string): Promise<StudioVisibility> => {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) throw new Error("Sign in to load brand studios.");
  const result = await backendFetch<StudioVisibility>(`brands/${brandId}/studio-visibility`, { token });
  if (!result.ok || !result.data) throw new Error("Could not load brand studio settings.");
  return result.data;
});
