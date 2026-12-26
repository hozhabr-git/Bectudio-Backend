"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";

import { requirePlatformOwner } from "@/features/auth/queries";
import { campaignStudioAgentKeys, type CampaignStudioAgentKey } from "@/features/campaign-studio/agent-system-prompts";
import { logAudit } from "@/lib/audit/logAudit";
import { createAdminClient } from "@/lib/supabase/admin";

const ADMIN_PATH = "/admin/campaign-studio/agents";

export async function publishCampaignStudioAgentPromptAction(formData: FormData) {
  const { profile } = await requirePlatformOwner(ADMIN_PATH);
  const key = String(formData.get("agentKey") ?? "") as CampaignStudioAgentKey;
  const prompt = String(formData.get("systemPrompt") ?? "").trim();
  if (!campaignStudioAgentKeys.includes(key)) throw new Error("Unknown Campaign Studio agent.");
  if (prompt.length < 40 || prompt.length > 20_000) throw new Error("System prompt must be between 40 and 20,000 characters.");
  const contentHash = createHash("sha256").update(prompt, "utf8").digest("hex");
  const { data, error } = await createAdminClient().rpc("publish_campaign_studio_agent_prompt_atomic", {
    p_agent_key: key,
    p_system_prompt: prompt,
    p_content_hash: contentHash,
    p_created_by: profile.id,
  });
  if (error) throw error;
  const version = Number(data);
  await logAudit({
    actorUserId: profile.id,
    actorRole: profile.global_role,
    action: "campaign_studio_agent_prompt_published",
    entityType: "campaign_studio_agent_prompt_versions",
    after: { agent_key: key, version, content_hash: contentHash, instruction_length: prompt.length },
  });
  revalidatePath(ADMIN_PATH);
}
