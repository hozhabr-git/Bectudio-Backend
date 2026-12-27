import type { MessageKey } from "@/lib/i18n/messages";
import type {
  PhaseProgress,
  SubstepProgress,
  SubstepState,
} from "@/features/app/build-progress";

type Translate = (
  key: MessageKey,
  vars?: Record<string, string | number>,
) => string;

const PHASE_TITLE: Record<PhaseProgress["key"], MessageKey> = {
  questionnaires: "roadmap.brandResearch",
  strategies: "roadmap.strategies",
  aesthetics: "roadmap.aesthetics",
  brain_build: "roadmap.brainBuild",
};

const PHASE_LEAD: Record<PhaseProgress["key"], MessageKey> = {
  questionnaires: "roadmap.brandResearchLead",
  strategies: "roadmap.strategiesLead",
  aesthetics: "roadmap.aestheticsLead",
  brain_build: "roadmap.brainBuildLead",
};

const SUBSTEP_TITLE: Record<string, MessageKey> = {
  questionnaires: "roadmap.questionnaires",
  "stakeholder-interviews": "roadmap.stakeholders",
  "futures-research": "roadmap.futures",
  "city-model": "roadmap.strategyCanvas",
  "visual-direction": "roadmap.visualDirection",
  "color-type-system": "roadmap.colorType",
  "asset-library": "roadmap.assetLibrary",
  "brain-build": "roadmap.brainBuild",
};

const SUBSTEP_LEAD: Record<string, MessageKey> = {
  questionnaires: "roadmap.questionnairesLead",
  "stakeholder-interviews": "roadmap.stakeholdersLead",
  "futures-research": "roadmap.futuresLead",
  "city-model": "roadmap.strategyCanvasLead",
  "visual-direction": "roadmap.visualDirectionLead",
  "color-type-system": "roadmap.colorTypeLead",
  "asset-library": "roadmap.assetLibraryLead",
};

export function phaseTitle(t: Translate, phase: PhaseProgress) {
  return t(PHASE_TITLE[phase.key]);
}

export function phaseLead(t: Translate, phase: PhaseProgress) {
  return t(PHASE_LEAD[phase.key]);
}

export function substepTitle(t: Translate, substep: SubstepProgress) {
  const key = SUBSTEP_TITLE[substep.id];
  return key ? t(key) : substep.title;
}

export function substepLead(t: Translate, substep: SubstepProgress) {
  if (substep.id === "brain-build") {
    if (substep.state === "locked") return t("roadmap.brainBuildUnlock");
    if (substep.description.includes("syncing")) {
      return t("roadmap.brainBuildSyncing");
    }
    return t("roadmap.brainBuildWaiting");
  }
  const key = SUBSTEP_LEAD[substep.id];
  return key ? t(key) : substep.description;
}

export function stateCopy(
  t: Translate,
  state: SubstepState,
  progress?: number,
) {
  if (state === "in-progress" && progress === 0) {
    return t("roadmap.readyToStart");
  }
  if (state === "done") return t("roadmap.completed");
  if (state === "in-progress") return t("roadmap.inProgress");
  if (state === "awaiting-review") return t("roadmap.awaitingReview");
  return t("roadmap.locked");
}
