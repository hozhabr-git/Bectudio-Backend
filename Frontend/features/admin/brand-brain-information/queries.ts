import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { paginatedRows, toSupabaseRange } from "@/lib/pagination";
import type { BrainBrand } from "./types";

export async function listBrainBrands(page: unknown, search: string) {
  const range = toSupabaseRange({ page, pageSize: 24 });
  let query = createAdminClient().from("brands").select("id,name,industry");
  if (search) query = query.ilike("name", `%${search.replace(/[\\%_]/g, "\\$&")}%`);
  const result = await query.order("name").order("id").range(range.from, range.to + 1);
  if (result.error) throw result.error;
  return paginatedRows((result.data ?? []) as BrainBrand[], range);
}

export async function getBrainBrand(id: string) {
  const { data, error } = await createAdminClient().from("brands").select("id,name,industry").eq("id", id).maybeSingle();
  if (error) throw error;
  return data as BrainBrand | null;
}
