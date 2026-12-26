"use server";

import { revalidatePath } from "next/cache";

import { requirePlatformOwner } from "@/features/auth/queries";
import { processPendingCampaignKnowledgeCleanup } from "@/features/campaign-studio/campaign-knowledge-cleanup-worker";
import { logAudit } from "@/lib/audit/logAudit";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/utils";

const ADMIN_PATH = "/admin/campaign-studio/agents";

export async function retryCampaignKnowledgeCleanupAction(formData: FormData) {
  const { profile } = await requirePlatformOwner(ADMIN_PATH);
  const publicationId = String(formData.get("publicationId") ?? "");
  if (!isUuid(publicationId)) throw new Error("Invalid cleanup publication.");
  const { data, error } = await createAdminClient().rpc(
    "retry_campaign_creative_foundation_knowledge_cleanup",
    { p_publication_id: publicationId, p_requested_by: profile.id },
  );
  if (error) throw error;
  if (data !== true) throw new Error("This cleanup is not eligible for a manual retry.");
  await logAudit({
    actorUserId: profile.id,
    actorRole: profile.global_role,
    action: "campaign_knowledge_cleanup_retry_requested",
    entityType: "campaign_creative_foundation_publications",
    entityId: publicationId,
  });
  await processPendingCampaignKnowledgeCleanup(publicationId);
  revalidatePath(ADMIN_PATH);
}
