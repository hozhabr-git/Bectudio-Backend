import "server-only";

import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
import type { CanonicalPresentation } from "@/features/campaign-studio/proposal-builder/presentation-contract";
import { assertCanonicalPresentation } from "@/features/campaign-studio/proposal-builder/presentation-validation";
import { contentHash, createPublicToken, hashPublicToken } from "@/features/campaign-studio/proposal-builder/presentation-workflow";
import { getCampaignPilotById } from "@/features/admin/campaign-studio/services";
import { campaignPresentationTemplates } from "@/features/campaign-studio/proposal-builder/presentation-templates";
import { logAudit } from "@/lib/audit/logAudit";
import { DomainError } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/utils";

function templateFor(presentation: CanonicalPresentation) {
  return campaignPresentationTemplates.find(
    (template) => template.templateId === presentation.setup.template.templateId && template.version === presentation.setup.template.version,
  );
}

export async function saveCampaignPresentation(input: { presentation: CanonicalPresentation }) {
  if (!isUuid(input.presentation.campaignId)) {
    throw new DomainError("PRESENTATION_INVALID_CAMPAIGN", "Campaign could not be verified.");
  }
  const { profile } = await requireCampaignStudioPilotUser(`/campaign-studio/${input.presentation.campaignId}/proposal-builder`);
  const template = templateFor(input.presentation);
  if (!template) throw new DomainError("PRESENTATION_TEMPLATE_INVALID", "The selected presentation template is unavailable.");
  assertCanonicalPresentation(input.presentation, template);

  const admin = createAdminClient();
  const existing = await admin
    .from("campaign_presentations")
    .select("id,version")
    .eq("campaign_pilot_id", input.presentation.campaignId)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (existing.error) throw existing.error;

  const now = new Date().toISOString();
  const nextVersion = Number(existing.data?.version ?? 0) + 1;
  const payload = {
    campaign_pilot_id: input.presentation.campaignId,
    version: nextVersion,
    lifecycle_state: input.presentation.lifecycle,
    canonical_json: input.presentation,
    content_hash: contentHash(input.presentation),
    created_by: profile.id,
    updated_at: now,
  };
  const inserted = await admin.from("campaign_presentations").insert(payload).select("id,version").single();
  if (inserted.error) throw inserted.error;
  const campaign = await getCampaignPilotById(input.presentation.campaignId);
  await logAudit({ actorUserId: profile.id, actorRole: profile.global_role, brandId: campaign?.brand.id ?? null, action: "proposal_section_updated", entityType: "campaign_presentation", entityId: inserted.data.id, after: { version: nextVersion, lifecycle: input.presentation.lifecycle } });
  return { presentationId: inserted.data.id, version: inserted.data.version };
}

export async function publishCampaignPresentation(input: { presentation: CanonicalPresentation }) {
  const saved = await saveCampaignPresentation({
    presentation: { ...input.presentation, lifecycle: "PUBLISHED" },
  });
  const token = createPublicToken();
  const admin = createAdminClient();
  const published = await admin.from("campaign_presentations").update({
    public_token_hash: hashPublicToken(token), published_at: new Date().toISOString(), revoked_at: null,
  }).eq("id", saved.presentationId);
  if (published.error) throw published.error;
  return { ...saved, token };
}

export async function getPublicCampaignPresentation(token: string) {
  if (!/^[A-Za-z0-9_-]{40,}$/.test(token)) return null;
  const result = await createAdminClient().from("campaign_presentations")
    .select("canonical_json,created_at")
    .eq("public_token_hash", hashPublicToken(token))
    .is("revoked_at", null)
    .not("published_at", "is", null)
    .maybeSingle();
  if (result.error) throw result.error;
  return result.data?.canonical_json as CanonicalPresentation | null;
}

export async function revokeCampaignPresentationPublicLink(input: { presentationId: string; campaignId: string }) {
  const { profile } = await requireCampaignStudioPilotUser(`/campaign-studio/${input.campaignId}/proposal-builder`);
  const result = await createAdminClient().from("campaign_presentations")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", input.presentationId)
    .eq("campaign_pilot_id", input.campaignId);
  if (result.error) throw result.error;
  await logAudit({ actorUserId: profile.id, actorRole: profile.global_role, action: "proposal_approved", entityType: "campaign_presentation", entityId: input.presentationId, after: { publicLink: "revoked" } });
}
