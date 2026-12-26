import "server-only";

import type { CreativeSource } from "@/features/campaign-studio/creative-ideation/types";
import { createAdminClient } from "@/lib/supabase/admin";

type LoadCampaignSourcesInput = {
  campaignId: string;
  brainBuildId: string | null;
  knowledgeSetId?: string | null;
  brainSnapshotOnly?: boolean;
  sources: CreativeSource[];
};

export function resolveCampaignEvidenceSource(
  explicitSource: string | null | undefined,
  sources: CreativeSource[],
  minimumScore = 0.2,
) {
  const normalized = explicitSource?.trim().toLocaleLowerCase();
  const exact = normalized
    ? sources.find(
        (source) =>
          source.fileId.trim().toLocaleLowerCase() === normalized ||
          source.filename.trim().toLocaleLowerCase() === normalized,
      )
    : null;
  if (exact) return exact.filename;

  const best = [...sources]
    .filter((source) => source.score === null || source.score >= minimumScore)
    .sort((left, right) => (right.score ?? 0) - (left.score ?? 0))[0];
  return best?.filename ?? null;
}

/**
 * Rejects citations originating from the global rule Vector Store. Campaign
 * evidence may be an original build input or a later human-approved artifact.
 */
export async function loadValidatedCampaignSources(input: LoadCampaignSourcesInput) {
  if (!input.brainBuildId || input.sources.length === 0) return [];
  const admin = createAdminClient();
  const [buildInputs, approvedArtifacts, knowledgeSources] = await Promise.all([
    admin
      .from("campaign_pilot_brain_build_inputs")
      .select("openai_file_id")
      .eq("brain_build_id", input.brainBuildId)
      .eq("ingestion_status", "READY"),
    input.brainSnapshotOnly
      ? Promise.resolve({ data: [], error: null })
      : admin
          .from("campaign_approved_knowledge_artifacts")
          .select("openai_file_id")
          .eq("campaign_pilot_id", input.campaignId)
          .eq("brain_build_id", input.brainBuildId)
          .eq("ingestion_status", "READY"),
    input.knowledgeSetId && !input.brainSnapshotOnly
      ? admin
          .from("campaign_knowledge_sources")
          .select("openai_file_id")
          .eq("knowledge_set_id", input.knowledgeSetId)
          .eq("ingestion_status", "READY")
      : Promise.resolve({ data: [], error: null }),
  ]);
  const error = buildInputs.error ?? approvedArtifacts.error ?? knowledgeSources.error;
  if (error) throw error;

  const allowed = new Set(
    [...(buildInputs.data ?? []), ...(approvedArtifacts.data ?? []), ...(knowledgeSources.data ?? [])]
      .flatMap((row) =>
        typeof row.openai_file_id === "string" ? [row.openai_file_id] : [],
      ),
  );
  return input.sources.filter((source) => allowed.has(source.fileId));
}
