"use server";

import { revalidatePath } from "next/cache";

import {
  brainstormProposalTrack,
  buildProposalArchitecture,
  evaluateProposalTrack,
  freezeProposalArchitecture,
  generateProposalSlideVisual,
  publishProposalWorkflow,
  proposalWorkflowFailure,
  reviewProposalBrief,
  saveProposalTrack,
  updateProposalSlides,
  uploadProposalLogo,
} from "@/features/campaign-studio/proposal-builder/proposal-workflow";

function text(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function refresh(campaignId: string) {
  revalidatePath(`/campaign-studio/${campaignId}/proposal-builder`);
}

export type ProposalWorkflowActionResult =
  | {
      ok: true;
      message: string;
      draft?: string;
      brief?: string;
      publicPath?: string;
    }
  | { ok: false; message: string };

export async function saveProposalTrackAction(
  formData: FormData,
): Promise<ProposalWorkflowActionResult> {
  const campaignId = text(formData, "campaignId");
  try {
    await saveProposalTrack({
      campaignId,
      trackKey: text(formData, "trackKey"),
      content: text(formData, "content"),
      source:
        text(formData, "source") === "BRAINSTORM" ? "BRAINSTORM" : "MANUAL",
      approve: text(formData, "approve") === "true",
    });
    refresh(campaignId);
    return { ok: true, message: "Department proposal saved." };
  } catch (error) {
    return { ok: false, message: proposalWorkflowFailure(error) };
  }
}

export async function brainstormProposalTrackAction(
  formData: FormData,
): Promise<ProposalWorkflowActionResult> {
  const campaignId = text(formData, "campaignId");
  try {
    const result = await brainstormProposalTrack({
      campaignId,
      trackKey: text(formData, "trackKey"),
      instruction: text(formData, "instruction"),
    });
    refresh(campaignId);
    return {
      ok: true,
      message: "One specialist Stage 6 idea is ready as an editable proposal.",
      draft: result.draft,
    };
  } catch (error) {
    return { ok: false, message: proposalWorkflowFailure(error) };
  }
}

export async function reviewProposalBriefAction(
  formData: FormData,
): Promise<ProposalWorkflowActionResult> {
  const campaignId = text(formData, "campaignId");
  try {
    const result = await reviewProposalBrief({
      campaignId,
      trackKey: text(formData, "trackKey"),
      instruction: text(formData, "instruction"),
    });
    return {
      ok: true,
      message: "A department-specific working brief is ready to copy.",
      brief: result.brief,
    };
  } catch (error) {
    return { ok: false, message: proposalWorkflowFailure(error) };
  }
}

export async function evaluateProposalTrackAction(
  formData: FormData,
): Promise<ProposalWorkflowActionResult> {
  const campaignId = text(formData, "campaignId");
  try {
    await evaluateProposalTrack({
      campaignId,
      trackKey: text(formData, "trackKey"),
    });
    refresh(campaignId);
    return { ok: true, message: "Evaluation findings are ready." };
  } catch (error) {
    return { ok: false, message: proposalWorkflowFailure(error) };
  }
}

export async function buildProposalArchitectureAction(
  campaignId: string,
): Promise<ProposalWorkflowActionResult> {
  try {
    await buildProposalArchitecture(campaignId);
    refresh(campaignId);
    return {
      ok: true,
      message:
        "Slide architecture created. Review its scope, order and exact presentation copy.",
    };
  } catch (error) {
    return { ok: false, message: proposalWorkflowFailure(error) };
  }
}

export async function saveProposalSlidesAction(input: {
  campaignId: string;
  slides: Array<{
    id: string;
    position: number;
    included: boolean;
    title: string;
    body: string;
    visualBrief: string;
  }>;
}): Promise<ProposalWorkflowActionResult> {
  try {
    await updateProposalSlides(input);
    refresh(input.campaignId);
    return { ok: true, message: "Slide architecture updated." };
  } catch (error) {
    return { ok: false, message: proposalWorkflowFailure(error) };
  }
}

export async function freezeProposalArchitectureAction(
  campaignId: string,
): Promise<ProposalWorkflowActionResult> {
  try {
    await freezeProposalArchitecture(campaignId);
    refresh(campaignId);
    return {
      ok: true,
      message:
        "Architecture confirmed. Slide copy is now frozen for visual production.",
    };
  } catch (error) {
    return { ok: false, message: proposalWorkflowFailure(error) };
  }
}

export async function uploadProposalLogoAction(
  formData: FormData,
): Promise<ProposalWorkflowActionResult> {
  const campaignId = text(formData, "campaignId");
  const kind = text(formData, "kind");
  const file = formData.get("file");
  try {
    if (!(file instanceof File) || (kind !== "brand" && kind !== "kanoon"))
      return { ok: false, message: "Choose a PNG logo first." };
    await uploadProposalLogo({ campaignId, kind, file });
    refresh(campaignId);
    return { ok: true, message: "Logo saved securely for the final renderer." };
  } catch (error) {
    return { ok: false, message: proposalWorkflowFailure(error) };
  }
}

export async function generateProposalSlideVisualAction(input: {
  campaignId: string;
  slideId: string;
}): Promise<ProposalWorkflowActionResult> {
  try {
    await generateProposalSlideVisual(input);
    refresh(input.campaignId);
    return {
      ok: true,
      message: "Slide background generated from the approved visual system.",
    };
  } catch (error) {
    return { ok: false, message: proposalWorkflowFailure(error) };
  }
}

export async function publishProposalWorkflowAction(
  campaignId: string,
): Promise<ProposalWorkflowActionResult & { publicPath?: string }> {
  try {
    const published = await publishProposalWorkflow(campaignId);
    refresh(campaignId);
    return {
      ok: true,
      message: "Public proposal link created.",
      publicPath: `/p/${published.token}`,
    };
  } catch (error) {
    return { ok: false, message: proposalWorkflowFailure(error) };
  }
}
