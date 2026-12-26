"use server";

import { revalidatePath } from "next/cache";

import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
import { getCreativeIdeationWorkspace } from "@/features/campaign-studio/creative-ideation/services";
import {
  creativeFoundationSectionDefinitions,
  isCreativeFoundationSectionKey,
  type CreativeFoundationSectionKey,
} from "@/features/campaign-studio/creative-ideation/types";
import { isDomainError } from "@/lib/errors";
import { logServerError } from "@/lib/logging/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/utils";

const pathFor = (campaignId: string) =>
  `/campaign-studio/${campaignId}/creative-ideation`;

function safeMessage(error: unknown, fallback: string) {
  if (isDomainError(error)) return error.message;
  if (error && typeof error === "object" && "message" in error) {
    const message = String((error as { message?: unknown }).message ?? "").trim();
    if (message) return message;
  }
  return fallback;
}

async function requireApplicableFoundationWorkspace(campaignId: string) {
  const workspace = await getCreativeIdeationWorkspace(campaignId);
  if (!workspace) throw new Error("Approved Strategy was not found.");
  if (!workspace.gate.unlocked || !workspace.knowledgeSet.brainBuildId) {
    throw new Error("An applicable READY Campaign Brain is required.");
  }
  return workspace;
}


export async function markCreativeDirectionReadyForVisualDevelopmentAction(
  input: {
    campaignId: string;
    sectionKey: CreativeFoundationSectionKey;
    directionId: string;
  },
) {
  if (
    !isUuid(input.campaignId) ||
    !isUuid(input.directionId) ||
    !isCreativeFoundationSectionKey(input.sectionKey)
  ) {
    return {
      ok: false as const,
      message: "Creative Direction readiness could not be verified.",
    };
  }

  try {
    const { profile } = await requireCampaignStudioPilotUser(
      pathFor(input.campaignId),
    );
    const workspace = await requireApplicableFoundationWorkspace(
      input.campaignId,
    );
    const { data, error } = await createAdminClient().rpc(
      "mark_campaign_creative_direction_ready_atomic",
      {
        p_campaign_pilot_id: input.campaignId,
        p_creative_brief_id: workspace.brief.id,
        p_section_key: input.sectionKey,
        p_direction_id: input.directionId,
        p_ready_by: profile.id,
      },
    );
    if (error || typeof data !== "string") {
      throw error ?? new Error("Creative Direction readiness was not returned.");
    }
    revalidatePath(pathFor(input.campaignId));
    return { ok: true as const, readinessId: data };
  } catch (error) {
    logServerError({
      label: "[creative-ideation] mark direction ready failed",
      error,
      metadata: {
        campaignId: input.campaignId,
        sectionKey: input.sectionKey,
        directionId: input.directionId,
      },
    });
    return {
      ok: false as const,
      message: safeMessage(
        error,
        "We couldn't mark this Creative Direction ready for Visual Development.",
      ),
    };
  }
}

export async function finalizeCreativeFoundationForVisualDevelopmentAction(input: {
  campaignId: string;
}) {
  return {
    ok: false as const,
    message: isUuid(input.campaignId)
      ? "Direct Strategy finalization is disabled. Run Final Coherence Review, then confirm the evaluated Candidate."
      : "Approved Strategy could not be verified.",
  };
}

export async function revertCreativeFoundationToCurrentSnapshotAction(input: {
  campaignId: string;
}) {
  if (!isUuid(input.campaignId)) {
    return {
      ok: false as const,
      message: "Approved Strategy could not be verified.",
    };
  }

  try {
    const { profile } = await requireCampaignStudioPilotUser(
      pathFor(input.campaignId),
    );
    const workspace = await requireApplicableFoundationWorkspace(
      input.campaignId,
    );
    const snapshot = workspace.foundationReadiness.currentSnapshot;
    if (!snapshot) throw new Error("The live Strategy is not available.");

    const admin = createAdminClient();
    const { data, error } = await admin
      .from("campaign_creative_foundation_snapshot_items")
      .select("section_key, direction_id")
      .eq("foundation_snapshot_id", snapshot.id);
    if (error) throw error;

    const snapshotDirections = (data ?? []).flatMap((item) => {
      const sectionKey = String(item.section_key);
      const directionId = String(item.direction_id);
      return isCreativeFoundationSectionKey(sectionKey) && isUuid(directionId)
        ? [{ sectionKey, directionId }]
        : [];
    });
    if (
      !creativeFoundationSectionDefinitions.every(({ key }) =>
        snapshotDirections.some((item) => item.sectionKey === key),
      ) || snapshotDirections.length !== creativeFoundationSectionDefinitions.length
    ) {
      throw new Error("The live Strategy does not contain all six Directions.");
    }

    for (const { sectionKey, directionId } of snapshotDirections) {
      const approval = await admin.rpc(
        "approve_campaign_creative_direction_atomic",
        {
          p_creative_brief_id: workspace.brief.id,
          p_section_key: sectionKey,
          p_direction_id: directionId,
          p_approved_by: profile.id,
        },
      );
      if (approval.error || approval.data !== directionId) {
        throw approval.error ?? new Error("A live Strategy Direction could not be restored.");
      }

      const readiness = await admin.rpc(
        "mark_campaign_creative_direction_ready_atomic",
        {
          p_campaign_pilot_id: input.campaignId,
          p_creative_brief_id: workspace.brief.id,
          p_section_key: sectionKey,
          p_direction_id: directionId,
          p_ready_by: profile.id,
        },
      );
      if (readiness.error || typeof readiness.data !== "string") {
        throw readiness.error ?? new Error("A live Strategy Direction could not be reconfirmed.");
      }
    }

    revalidatePath(pathFor(input.campaignId));
    return { ok: true as const };
  } catch (error) {
    logServerError({
      label: "[creative-ideation] revert Foundation failed",
      error,
      metadata: { campaignId: input.campaignId },
    });
    return {
      ok: false as const,
      message: safeMessage(
        error,
        "We couldn’t restore the live Strategy Directions.",
      ),
    };
  }
}

export async function createCreativeFoundationSnapshotAction(input: {
  campaignId: string;
}) {
  return {
    ok: false as const,
    message: isUuid(input.campaignId)
      ? "Direct Snapshot creation is disabled. Publish an evaluated Strategy Candidate instead."
      : "Approved Strategy could not be verified.",
  };
}
