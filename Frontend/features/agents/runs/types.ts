import type { CatalogAgentKey } from "@/features/agents/catalog/types";

export type AgentRunSource = {
  fileName: string;
  score: number | null;
};

export type AgentRunRetrievedSource = AgentRunSource & {
  providerFileId: string | null;
  attributes: Record<string, string | number | boolean> | null;
};

export type AgentRunOutcome = "question" | "ready" | "complete";

export type PublicationFileRecord = {
  kind: "pdf" | "pptx";
  path: string;
  label: string;
};

export type AgentRunFormState = {
  status: "idle" | "error" | "success";
  message: string;
  answer?: string;
  sources?: AgentRunSource[];
  runId?: string;
  agentKey?: CatalogAgentKey;
  imagePaths?: string[];
  videoPaths?: string[];
  fileHtml?: string;
  overlayHtml?: string;
  publicationFiles?: PublicationFileRecord[];
  outcome?: AgentRunOutcome;
  generationPrompt?: string;
  routedSkillKey?: string;
};

export type AgentRunHistoryItem = {
  id: string;
  agentId: string;
  brandId: string;
  userId: string | null;
  promptExcerpt: string;
  chatPreviews?: string[];
  /** Storage path of the picture this message edits. */
  editImagePath?: string;
  answerExcerpt: string;
  model: string | null;
  sources: AgentRunSource[];
  createdAt: string | null;
  /** When the user sent this turn. Earlier than createdAt when the reply finished later. */
  startedAt?: string | null;
  imagePaths: string[];
  videoPaths: string[];
  mediaPrompt?: string;
  fileHtml?: string;
  filePath?: string;
  pinnedPaths?: string[];
  overlayHtml?: string;
  publicationFiles?: PublicationFileRecord[];
};

export type AgentRunResult = {
  runId: string;
  answer: string;
  sources: AgentRunSource[];
  model: string;
  imagePaths?: string[];
  videoPaths?: string[];
  fileHtml?: string;
  overlayHtml?: string;
  publicationFiles?: PublicationFileRecord[];
  outcome?: AgentRunOutcome;
  generationPrompt?: string;
  routedSkillKey?: string;
};

export type AgentKnowledgeModuleScope = {
  requiredModuleTypes: string[];
  filteredModuleIds: string[];
  filter:
    | {
        key: "module_id";
        type: "eq" | "in";
        value: string | string[];
      }
    | null;
};

