import "server-only";

import { DEVELOPMENT_USER_BRAND_NAME } from "@/features/development/access";
import { createAdminClient } from "@/lib/supabase/admin";

export async function ensureDevelopmentUserBrand(createdBy: string) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("brands")
    .select("id, name")
    .ilike("name", DEVELOPMENT_USER_BRAND_NAME)
    .limit(1);
  if (error) throw error;
  const existing = (data?.[0] as { id: string; name: string } | undefined) ?? null;
  if (existing) return existing;

  const { data: created, error: insertError } = await admin
    .from("brands")
    .insert({
      name: DEVELOPMENT_USER_BRAND_NAME,
      status: "CREATED",
      created_by: createdBy,
    })
    .select("id, name")
    .single();
  if (insertError) throw insertError;
  return created as { id: string; name: string };
}
