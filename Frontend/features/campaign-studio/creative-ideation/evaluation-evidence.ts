import "server-only";

import { resolveCampaignEvidenceSource } from "@/features/campaign-studio/campaign-source-evidence";
import type {
  CreativeFoundationSectionKey,
  CreativeSource,
} from "@/features/campaign-studio/creative-ideation/types";

export type NormalizedCreativeEvaluation = {
  sectionKey: CreativeFoundationSectionKey | null;
  status: "ALIGNED" | "NEEDS_ATTENTION" | "INSUFFICIENT_EVIDENCE";
  explanation: string;
  violatedCriteria: string[];
  evidenceSource: string | null;
  confidence: number;
};

export function validateEvaluationEvidence(
  evaluation: NormalizedCreativeEvaluation,
  sources: CreativeSource[],
): NormalizedCreativeEvaluation {
  if (evaluation.status === "INSUFFICIENT_EVIDENCE") {
    return {
      ...evaluation,
      status: "INSUFFICIENT_EVIDENCE",
      violatedCriteria: [],
      evidenceSource: null,
    };
  }
  const evidenceSource = resolveCampaignEvidenceSource(
    evaluation.evidenceSource,
    sources,
  );
  if (evidenceSource) return { ...evaluation, evidenceSource };
  return {
    ...evaluation,
    status: "INSUFFICIENT_EVIDENCE",
    explanation: "Campaign Brain evidence was not returned for this finding.",
    violatedCriteria: [],
    evidenceSource: null,
  };
}
