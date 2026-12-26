"use server";

import { revalidatePath } from "next/cache";

import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
import { getCurrentApplicableCampaignBrainBuild } from "@/features/campaign-studio/creative-ideation/services";
import {
  artDirectionDraftFromText,
  evaluateArtDirection,
  generateArtDirection,
  isCompleteArtDirectionContent,
  markArtDirectionReadyForKeyVisuals,
  structureUserArtDirection,
  type ArtDirectionContent,
} from "@/features/campaign-studio/visual-development/art-direction";
import {
  analyzeAndRegisterUploadedKeyVisualConcept,
  evaluateKeyVisualConcept,
  generateAlignedKeyVisualConcept,
  selectKeyVisualForMoodboard,
} from "@/features/campaign-studio/visual-development/key-visual-concepts";
import {
  evaluateKeyVisualMoodboard,
  generateKeyVisualMoodboard,
  markKeyVisualMoodboardReadyForProposal,
  registerUploadedKeyVisualMoodboard,
} from "@/features/campaign-studio/visual-development/key-visual-moodboard";
import { isDomainError } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/utils";
import { logServerError } from "@/lib/logging/server";

export type VisualDevelopmentActionResult =
  { ok: true; message: string; id?: string } | { ok: false; message: string };

export type StructureArtDirectionActionResult =
  | {
      ok: true;
      message: string;
      content: ArtDirectionContent;
      complete: boolean;
    }
  | {
      ok: false;
      message: string;
      content: ArtDirectionContent;
      complete: false;
    };

const pathFor = (campaignId: string) =>
  `/campaign-studio/${campaignId}/visual-development`;

function safeMessage(error: unknown, fallback: string) {
  if (isDomainError(error) && error.code === "openrouter_config") {
    return "Image generation is not configured for this workspace. Contact an administrator to enable it.";
  }
  return isDomainError(error) ? error.message : fallback;
}

async function runAction(
  campaignId: string,
  success: string,
  fallback: string,
  action: () => Promise<{ id?: string } | void>,
): Promise<VisualDevelopmentActionResult> {
  try {
    const result = await action();
    revalidatePath(pathFor(campaignId));
    return {
      ok: true,
      message: success,
      id: result && "id" in result ? result.id : undefined,
    };
  } catch (error) {
    logServerError({
      label: "[visual-development] UI action failed",
      error,
      metadata: { campaignId },
    });
    return { ok: false, message: safeMessage(error, fallback) };
  }
}

export async function generateArtDirectionUiAction(input: {
  campaignId: string;
  foundationSnapshotId: string;
  request: string;
}) {
  return runAction(
    input.campaignId,
    "Visual Language draft is ready to explore.",
    "Visual Language could not be generated.",
    async () => {
      const result = await generateArtDirection(input);
      return { id: result.artDirectionId };
    },
  );
}

export async function evaluateArtDirectionUiAction(input: {
  campaignId: string;
  artDirectionId: string;
}) {
  return runAction(
    input.campaignId,
    "Campaign Brain response is ready.",
    "The Visual Language could not be evaluated.",
    async () => {
      await evaluateArtDirection(input);
    },
  );
}

export async function structureArtDirectionUiAction(input: {
  campaignId: string;
  foundationSnapshotId: string;
  text: string;
}): Promise<StructureArtDirectionActionResult> {
  const fallback = artDirectionDraftFromText(input.text);
  try {
    const result = await structureUserArtDirection(input);
    return {
      ok: true,
      message: result.complete
        ? "Review the structured Visual Language before saving."
        : "The structured draft is incomplete. Complete the highlighted fields before saving.",
      content: result.content,
      complete: result.complete,
    };
  } catch (error) {
    return {
      ok: false,
      message: safeMessage(
        error,
        "Visual Language could not be structured. Your text is preserved below so you can complete it manually.",
      ),
      content: fallback,
      complete: false,
    };
  }
}

export async function markArtDirectionReadyUiAction(input: {
  campaignId: string;
  artDirectionId: string;
}) {
  return runAction(
    input.campaignId,
    "Visual Language is ready for Key Visual development.",
    "Visual Language could not be marked ready.",
    async () => {
      const result = await markArtDirectionReadyForKeyVisuals(input);
      return { id: result.artDirectionId };
    },
  );
}

export async function saveArtDirectionUiAction(input: {
  campaignId: string;
  foundationSnapshotId: string;
  content: ArtDirectionContent;
}) {
  if (
    !isUuid(input.campaignId) ||
    !isUuid(input.foundationSnapshotId) ||
    !isCompleteArtDirectionContent(input.content)
  )
    return {
      ok: false as const,
      message: "Complete every Visual Language field before saving.",
    };
  return runAction(
    input.campaignId,
    "Visual Language changes were saved as a new draft.",
    "Visual Language changes could not be saved.",
    async () => {
      const { profile } = await requireCampaignStudioPilotUser(
        pathFor(input.campaignId),
      );
      const admin = createAdminClient();
      const applicable = await getCurrentApplicableCampaignBrainBuild(
        input.campaignId,
      );
      if (!applicable) throw new Error("Campaign Brain is not applicable.");
      const { data: snapshot, error: snapshotError } = await admin
        .from("campaign_creative_foundation_snapshots")
        .select("id,creative_brief_id,snapshot_hash,brain_build_id,status")
        .eq("id", input.foundationSnapshotId)
        .eq("campaign_pilot_id", input.campaignId)
        .maybeSingle();
      if (
        snapshotError ||
        !snapshot ||
        snapshot.status !== "READY" ||
        snapshot.brain_build_id !== applicable.brain_build_id
      )
        throw snapshotError ?? new Error("Approved Strategy is not ready.");
      const { data: rule, error: ruleError } = await admin
        .from("campaign_visual_development_rule_versions")
        .select("version,content_hash")
        .eq("is_current", true)
        .maybeSingle();
      if (ruleError || !rule)
        throw (
          ruleError ?? new Error("Visual Development rules are unavailable.")
        );
      const { data, error } = await admin.rpc(
        "create_campaign_art_direction_draft_atomic",
        {
          p_campaign_pilot_id: input.campaignId,
          p_creative_brief_id: snapshot.creative_brief_id,
          p_brain_build_id: applicable.brain_build_id,
          p_campaign_vector_store_id: applicable.vector_store_id,
          p_foundation_snapshot_id: snapshot.id,
          p_foundation_snapshot_hash: snapshot.snapshot_hash,
          p_content: input.content,
          p_evidence_refs: [],
          p_rule_version: rule.version,
          p_rule_content_hash: rule.content_hash,
          p_prompt_version: "human-edit-v1",
          p_provider: "human",
          p_model: "manual",
          p_created_by: profile.id,
        },
      );
      if (error || typeof data !== "string")
        throw error ?? new Error("Visual Language draft was not created.");
      return { id: data };
    },
  );
}

export async function generateKeyVisualUiAction(input: {
  campaignId: string;
  artDirectionId: string;
  intent?: string;
}) {
  return runAction(
    input.campaignId,
    "Key Visual generated.",
    "Key Visual could not be generated.",
    async () => {
      const result = await generateAlignedKeyVisualConcept({
        ...input,
        intent: input.intent ?? "",
        rightsStatus: "PROVIDER_TERMS",
        provenance: {
          source: "visual_development_workspace",
          rights_basis: "provider_terms",
        },
      });
      return { id: result.candidateId };
    },
  );
}

export async function uploadKeyVisualUiAction(formData: FormData) {
  const campaignId = String(formData.get("campaignId") ?? "");
  const artDirectionId = String(formData.get("artDirectionId") ?? "");
  const file = formData.get("file");
  if (!(file instanceof File))
    return {
      ok: false as const,
      message: "Choose a PNG Key Visual to upload.",
    };
  return runAction(
    campaignId,
    "Key Visual uploaded and prepared for 5.5 evaluation.",
    "Key Visual upload could not be completed.",
    async () => {
      const result = await analyzeAndRegisterUploadedKeyVisualConcept({
        campaignId,
        artDirectionId,
        file,
        intent: String(formData.get("caption") ?? ""),
      });
      return { id: result.candidateId };
    },
  );
}

export async function evaluateKeyVisualUiAction(input: {
  campaignId: string;
  candidateId: string;
}) {
  return runAction(
    input.campaignId,
    "Creative Reflection is ready for this concept.",
    "The visual concept could not be evaluated.",
    async () => {
      await evaluateKeyVisualConcept(input);
    },
  );
}

export async function selectKeyVisualUiAction(input: {
  campaignId: string;
  candidateId: string;
  selected: boolean;
}) {
  return runAction(
    input.campaignId,
    input.selected
      ? "Concept selected for the Moodboard."
      : "Concept removed from the Moodboard selection.",
    "The Moodboard selection could not be updated.",
    async () => {
      await selectKeyVisualForMoodboard(input);
    },
  );
}

export async function generateMoodboardUiAction(input: {
  campaignId: string;
  artDirectionId: string;
  intent: string;
}) {
  return runAction(
    input.campaignId,
    "Moodboard draft is ready.",
    "Moodboard could not be generated.",
    async () => {
      const result = await generateKeyVisualMoodboard(input);
      return { id: result.moodboardId };
    },
  );
}

export async function uploadMoodboardUiAction(formData: FormData) {
  const campaignId = String(formData.get("campaignId") ?? "");
  const artDirectionId = String(formData.get("artDirectionId") ?? "");
  const file = formData.get("file");
  if (!(file instanceof File))
    return { ok: false as const, message: "Choose a PNG Moodboard to upload." };
  return runAction(
    campaignId,
    "Moodboard uploaded and ready for 5.5 evaluation.",
    "Moodboard upload could not be completed.",
    async () => {
      const result = await registerUploadedKeyVisualMoodboard({
        campaignId,
        artDirectionId,
        file,
        caption: String(formData.get("caption") ?? ""),
      });
      return { id: result.moodboardId };
    },
  );
}

export async function evaluateMoodboardUiAction(input: {
  campaignId: string;
  moodboardId: string;
}) {
  return runAction(
    input.campaignId,
    "Moodboard Creative Reflection is ready.",
    "Moodboard could not be evaluated.",
    async () => {
      await evaluateKeyVisualMoodboard(input);
    },
  );
}

export async function markMoodboardReadyUiAction(input: {
  campaignId: string;
  moodboardId: string;
}) {
  return runAction(
    input.campaignId,
    "Moodboard approved for Proposal.",
    "Moodboard could not be approved for Proposal.",
    async () => {
      const result = await markKeyVisualMoodboardReadyForProposal(input);
      return { id: result.moodboardId };
    },
  );
}
