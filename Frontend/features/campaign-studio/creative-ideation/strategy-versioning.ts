import type {
  CreativeFoundationSectionKey,
  CreativeStrategyPendingChange,
} from "@/features/campaign-studio/creative-ideation/types";

type PendingChangeCandidate = {
  sectionKey: CreativeFoundationSectionKey;
  approvedDirection: {
    id: string;
    title: string | null;
    content: string;
    contentHash: string;
  };
  readiness: {
    brainBuildId: string;
    ruleVersion: string;
    ruleContentHash: string;
  };
  snapshotItem: {
    directionId: string;
    title: string | null;
    content: string;
    contentHash: string;
  };
  snapshotPins: {
    brainBuildId: string;
    ruleVersion: string;
    ruleContentHash: string;
  };
  currentBrainBuildNumber: number | null;
};

export function deriveCreativeStrategyPendingChange(
  candidate: PendingChangeCandidate,
): CreativeStrategyPendingChange | null {
  const contentChanged =
    candidate.approvedDirection.contentHash !==
    candidate.snapshotItem.contentHash;
  const pinChanges = {
    brainBuild:
      candidate.readiness.brainBuildId !== candidate.snapshotPins.brainBuildId,
    ruleVersion:
      candidate.readiness.ruleVersion !== candidate.snapshotPins.ruleVersion,
    ruleContent:
      candidate.readiness.ruleContentHash !==
      candidate.snapshotPins.ruleContentHash,
  };

  if (
    !contentChanged &&
    !pinChanges.brainBuild &&
    !pinChanges.ruleVersion &&
    !pinChanges.ruleContent
  ) {
    return null;
  }

  return {
    sectionKey: candidate.sectionKey,
    contentChanged,
    baseline: {
      directionId: candidate.snapshotItem.directionId,
      title: candidate.snapshotItem.title,
      content: candidate.snapshotItem.content,
      contentHash: candidate.snapshotItem.contentHash,
    },
    current: {
      directionId: candidate.approvedDirection.id,
      title: candidate.approvedDirection.title,
      content: candidate.approvedDirection.content,
      contentHash: candidate.approvedDirection.contentHash,
    },
    pinChanges,
    snapshotPins: candidate.snapshotPins,
    currentPins: {
      brainBuildId: candidate.readiness.brainBuildId,
      brainBuildNumber: candidate.currentBrainBuildNumber,
      ruleVersion: candidate.readiness.ruleVersion,
      ruleContentHash: candidate.readiness.ruleContentHash,
    },
  };
}
