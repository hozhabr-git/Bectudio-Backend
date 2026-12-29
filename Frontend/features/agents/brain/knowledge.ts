import "server-only";
import { listBrainAttachments } from "@/features/brain-attachments/queries";
import { buildBrainAttachmentKnowledge } from "@/features/brain-attachments/knowledge";
import { brainPrompt } from "./brain-prompt";
import { cookies } from "next/headers";
import { ACCESS_COOKIE, backendFetch } from "@/lib/backend/api";
import { searchOpenAIBrandKnowledge } from "@/features/rag/openai-file-search";
import { buildQuestionnaireKnowledge, type BrainQuestionnaire } from "./questionnaire-context";

export async function searchBrandBrainKnowledge({ brandId, query, topK = 8 }: {
  brandId: string;
  query: string;
  topK?: number;
}) {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) throw new Error("Authentication required");
  const result = await backendFetch<BrainQuestionnaire>(`brands/${encodeURIComponent(brandId)}/intake/page`, { token });
  if (!result.ok || !result.data) throw new Error(result.message || "Could not load brand questionnaire");
  const knowledge = buildQuestionnaireKnowledge(result.data, brandId, query);
  const attachments = buildBrainAttachmentKnowledge(await listBrainAttachments(brandId), brandId, query);
  const shared = {
    context: [brainPrompt, knowledge.context, attachments.context].filter(Boolean).join("\n\n"),
    retrievedSources: [...knowledge.retrievedSources,...attachments.retrievedSources],
    displaySources: [...knowledge.displaySources,...attachments.displaySources],
  };
  // Saved answers are immediately usable; no embeddings, submission, or admin build is required.
  if (shared.retrievedSources.length) return shared;
  return searchOpenAIBrandKnowledge({ brandId, query, topK });
}
