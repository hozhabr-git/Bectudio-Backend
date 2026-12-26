import "server-only";

import type { CampaignExecutionAssetBrief } from "@/features/campaign-studio/proposal-builder/evaluator-6-contract";
import type { Evaluator6KnowledgeScope } from "@/features/campaign-studio/proposal-builder/evaluator-6-scope";
import type { CreativeAssetType } from "@/features/campaign-studio/proposal-builder/creative-asset-catalog";

function sectionText(
  scope: Evaluator6KnowledgeScope,
  key: string,
): string | null {
  const section = scope.foundation.sections.find(
    (candidate) => candidate.key === key,
  );
  const content = section?.content;
  return typeof content === "string" && content.trim() ? content.trim() : null;
}

function firstSentence(value: string, max = 400) {
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1).trimEnd()}…`;
}

/**
 * Names a written Asset after its own opening line.
 *
 * The saved-Assets list already prints the Asset type on its own row, so
 * titling every Asset with its type left four Copywriting Assets looking
 * identical. The first real line of the copy is what a person recognises the
 * Asset by, so that becomes the title and the type stays where it was.
 */
function headline(content: string, fallback: string) {
  const line = content
    .split("\n")
    .map((row) =>
      row
        .replace(/^\s*(?:#{1,6}|[-*+•]|\d+[.)])\s*/, "")
        .replace(/[*_`~]/g, "")
        .trim(),
    )
    .find((row) => row.length > 0);
  if (!line) return fallback;
  return line.length <= 72 ? line : `${line.slice(0, 71).trimEnd()}…`;
}

/**
 * Builds the Asset Brief from knowledge the Campaign already holds.
 *
 * Every field here is recorded in the approved Creative Foundation and Art
 * Direction, so asking a user to retype it would only invite drift between the
 * Brief and the strategy it is supposed to express. The user chooses the Asset
 * type; the Brief follows from the Campaign.
 */
export function deriveAssetBrief(
  scope: Evaluator6KnowledgeScope,
  assetType: CreativeAssetType,
  options?: { content?: string },
): CampaignExecutionAssetBrief {
  const bigIdea = sectionText(scope, "BIG_IDEA");
  const messaging = sectionText(scope, "MESSAGING_HIERARCHY");
  const narrative = sectionText(scope, "BRAND_NARRATIVE");
  const territories = sectionText(scope, "CREATIVE_TERRITORIES");

  const intendedMessage =
    messaging ?? bigIdea ?? narrative ?? "Carry the approved campaign message.";

  const purpose = assetType.guidance.trim()
    ? `${assetType.label}: ${assetType.guidance.trim()}`
    : `Produce the ${assetType.label} execution for this campaign.`;

  // Constraints come from the Art Direction's own don't list where it has one,
  // so the Evaluator judges against the same limits the Asset was built under.
  const artDont = scope.artDirection.content?.dont;
  const constraints = Array.isArray(artDont)
    ? artDont.flatMap((item) => (typeof item === "string" ? [item] : [])).slice(0, 12)
    : [];

  return {
    title: options?.content?.trim()
      ? headline(options.content, assetType.label)
      : assetType.label,
    purpose: firstSentence(purpose),
    intended_message: firstSentence(intendedMessage),
    touchpoint: assetType.defaultTouchpoint,
    audience: territories ? firstSentence(territories) : null,
    constraints,
  };
}
