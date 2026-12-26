import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";

import { getBrandBrainWorkspace } from "@/features/agents/brain/queries";
import {
  canActivateAgentRole,
  catalogAgentDefinitions,
  catalogAgentKeyFromRoute,
  isCatalogAgentKey,
} from "@/features/agents/catalog/schema";
import type { CatalogAgentKey } from "@/features/agents/catalog/types";
import {
  createAgentRunResponse,
  loadSkillBrainKnowledge,
} from "@/features/agents/runs/llm";
import { latestChatImagePath, listRecentAgentTurns } from "@/features/agents/runs/queries";
import {
  agentRunProvider,
  chatContextSince,
  buildAgentKnowledgeModuleScope,
  extractOutputFileHtml,
  extractOutputFilePath,
  extractOutputImagePaths,
  extractOutputPublicationFiles,
  extractOutputVideoPaths,
  outputOwnsStoragePath,
  parseOwnedAgentMediaPath,
  parseRequiredModuleTypes,
  parseSentAt,
  toAgentRunAuditMetadata,
} from "@/features/agents/runs/schema";
import type { SkillConversationTurn } from "@/features/agents/skill-services/question-resolution";
import type {
  AgentKnowledgeModuleScope,
  AgentRunResult,
} from "@/features/agents/runs/types";
import {
  agentImagesBucket,
  agentDocumentStoragePath,
  deleteAgentMedia,
  downloadAgentImage,
  uploadAgentBinary,
  uploadAgentDocumentHtml,
  uploadAgentHistoryImage,
  uploadAgentVideoMp4,
} from "@/features/agents/runs/image-storage";
import {
  buildEditableBrochurePptx,
  buildPrintBrochurePdf,
  publicationDocumentModel,
} from "@/features/agents/runs/publication-pack";
import { brochureFromPublication } from "@/features/agents/runs/skills-preparing-prompt/publication";
import {
  artworkCopyFromText,
  artworkLines,
} from "@/features/agents/runs/image-type-overlay";
import { promptWithoutForbiddenSalesText } from "@/features/agents/runs/forbidden-artwork-text";
import {
  runSkillExceptionSequence,
  editOnlyException,
  skillExceptionFor,
  skillExceptionGenerateModel,
  skillVideoExceptionFor,
  userSkipsArtworkCopy,
} from "@/features/agents/runs/skill-exception-handler";
import type { ImageEditRegion } from "@/features/agents/runs/region-edit";
import { annotateImageRegions } from "@/features/agents/runs/region-edit-image";
import type { UserProfile } from "@/features/auth/types";
import {
  attachRunUsage,
  recordRunUsage,
  withRunUsageReservation,
} from "@/features/openrouter/usage";
import { logAudit } from "@/lib/audit/logAudit";
import {
  resolveUserFacingLanguage,
  type ResolvedUserFacingLanguage,
} from "@/lib/ai/user-facing-language";
import { DomainError, isDomainErrorWithCode } from "@/lib/errors";
import { readLlmModel } from "@/lib/llm/config";
import { logServerError, logServerInfo } from "@/lib/logging/server";
import { isSkippableOpenRouterError } from "@/lib/openai/errors";
import { requestedImageCount } from "@/features/agents/runs/generation-limits";
import {
  configuredImageAspectRatio,
  imageFormatsForRequest,
} from "@/features/agents/runs/image-format";
import {
  configuredImageModel,
  resolveImageModelForProvider,
} from "@/lib/image/config";
import { higgsfieldImageReferenceLimit } from "@/lib/image/higgsfield";
import { openRouterImageReferenceLimit } from "@/lib/image/openrouter";
import { generateImage } from "@/lib/openrouter/image";
import { generateVideo } from "@/lib/video";
import {
  configuredVideoModel,
  readDefaultVideoQuality,
} from "@/lib/video/config";
import {
  collectBrandVideoReferences,
  resolveBrandVisualRoster,
  stillsToImageInputReferences,
} from "@/features/brand-assets/generation";
import {
  chatAttachmentStills,
  chatStillInstruction,
  referenceGenerationNote,
  skillChatAttachmentPrompt,
  skillReferenceFidelity,
  visibleChatPrompt,
  type ChatImageAttachment,
} from "@/features/agents/runs/chat-attachment";
import type { BrandImageReferenceRole } from "@/features/brand-assets/types";
import { inferBrandDemand } from "@/features/agents/brand-chat/demand";
import {
  asDownloadableHtml,
  campaignTextLanguage,
  sectionDocumentTitle,
} from "@/features/agents/runs/artifact-documents";
import {
  assignedGenerationStills,
  assignedVipPackageFeed,
  listBrandChatSkills,
  relatedBrandSkills,
  resolveRuntimeSkillPrompt,
} from "@/features/agents/skills/resolve";
import {
  handoffSkillNames,
  isPosterIntakeQuestion,
  isSkillCallReply,
  matchCallableSkill,
  copywriterChatPrompt,
  copywriterCopyToBuild,
  isCopywriterGenerateRequest,
  withCopywriterConfirmation,
  matchSkillRole,
  relatedSkillCallInstruction,
  repeatedSettledQuestion,
  settledQuestionOptions,
  requestedSkillRole,
  skillCallName,
  skillHelpPrompt,
  skillProductionPrompt,
  studioCampaignPrompt,
  studioPluginContinuePrompt,
  studioOwnedWorkPrompt,
  studioPluginHelpPrompt,
  userAskedToGenerate,
  type CallableBrandSkill,
} from "@/features/agents/skills/skill-calls";
import { readVipSkillFile } from "@/features/agents/skills/vip-files";
import {
  alignPromptToChosenProducts,
  assembleGenerationPrompt,
  chosenGenerationLock,
  generationFontLine,
  generationCharacterText,
  keepRequestedCharacterStills,
  keepRequestedProductStills,
  orderVideoReferenceStills,
  logoOnceLock,
  productFidelityLock,
  limitAnswerToRequestedProducts,
  listVipSkillDocuments,
  orderGenerationReferences,
  requestedProductInstruction,
  vipSkillPackageFeed,
} from "@/features/agents/skills/vip-files";
import {
  attachKnownChoiceOptions,
  holdForRosterChoice,
  rosterListsForContext,
  unansweredRosterQuestion,
} from "@/features/agents/skills/choice-buttons";
import { chatItemSuggestionsEnabled } from "@/features/agents/runs/chat-suggestions";
import {
  applyDesignMockup,
  applyPresentationChanges,
} from "@/features/agents/runs/design-mockup";
import {
  chosenSubjectRule,
  getAgentSystemPrompt,
} from "@/features/agents/runs/prompts";
import { officialNamesRule } from "@/features/agents/runs/skills-preparing-prompt/read-vip-skill";
import {
  buildSkillBrainPrefeed,
  buildSkillRuntimeContract,
  buildStandaloneSkillPrefeed,
  buildStandaloneSkillRuntimeContract,
} from "@/features/agents/skill-services/services";
import {
  actionForBuildCommand,
  isBuildCommand,
  refersToCopywriterWithoutCopy,
  approvedCampaignDocument,
  approvedFileDocument,
  approvedSocialDocument,
  socialDownloadTitle,
  socialContinueRetryPrompt,
  socialReplyStalled,
  wantsSocialDownload,
  withSocialDownloadQuestion,
  buildCommandRunsImageSkill,
  alignPromptToCurrentCast,
  approvedVisualPrompt,
  confirmedVideoScene,
  briefProductionSeed,
  campaignContinuePrompt,
  campaignContinueRetryPrompt,
  chatTextWithDownloadNotice,
  currentChatTranscript,
  keepOpeningOnSheet,
  campaignReplyStalled,
  documentExportAllowed,
  downloadDocumentForPage,
  fileContinuePrompt,

  fileContinueRetryPrompt,
  fileReplyStalled,
  wantsGeneratedDownload,
  withCampaignDownloadQuestion,
  fileDownloadNotice,
  sectionDocumentReady,
  copyNextStepKind,
  isCopyDraft,
  creativeBriefApprovalFollowUp,
  creativeChoicePrompt,
  conversationMemoryText,
  deliveredVisualPrompt,
  applyArtworkLanguage,
  artworkCopyBeforeLanguage,
  artworkLanguageQuestion,
  generationHoldQuestion,
  isGenerationConfirmQuestion,
  latestShownScenario,
  keepChosenArtworkCopy,
  imageFollowUpScenarioHold,
  formatImageApproval,
  formatSceneOnlyApproval,
  parseProposedImageBrief,
  promptEditsLatestImage,
  readGenerationReadiness,
  promptForGenerationHold,
  promptForVideoGenerationHold,
  approvedPublicationBuild,
  approvedPublicationFile,
  publicationSceneReady,
  publicationExportChoice,
  imageBuildPrompt,
  imageEditPrompt,
  isImageGenerationRefusal,
  isProductionBrief,
  answeredChoiceFollowUp,
  presentUserQuestion,
  shouldRetryAfterRepeatedChoice,
  recoverRefusedGeneration,
  scopeRosterAnswer,
  userFacingSkillText,
  withCopyNextStep,
  withoutCopyNextStep,
  prematurePublicationBuild,
  publicationContinuePrompt,
  publicationContinueRetryPrompt,
  publicationFileReady,
  publicationReplyStalled,
  offersBareDownloadLink,
  stripDownloadOffer,
  socialContinuePrompt,
  userConfirmedDeliverable,
  readyImagePrompt,
  readyVideoPrompt,
  videoDirectorGenerationHold,
  visualScenarioHold,
  shouldForceProduceAfterBriefApproval,
} from "@/features/agents/skill-services/question-resolution";
import {
  runOpenAISkillAgent,
  type SkillAgentRuntime,
} from "@/features/agents/runs/skill-agent-sdk";
import {
  characterSheetPrompt,
  collectHiggsfieldVideoReferences,
  ensurePromptMentions,
  extractHiggsfieldMentions,
} from "@/lib/video/prompt-tags";
import {
  coerceVideoAspectRatio,
  coerceVideoDurationSeconds,
  coerceVideoModel,
  coerceVideoQuality,
  getVideoMaxDurationSeconds,
  DEFAULT_VIDEO_ASPECT_RATIO,
  DEFAULT_VIDEO_DURATION_SECONDS,
  isHiggsfieldImageModel,
  isImageModelId,
  isOpenRouterImageModel,
  type ImageAspectRatioId,
  type ImageModelId,
  type TextModelId,
  type VideoAspectRatioId,
  type VideoModelId,
  type VideoQualityId,
} from "@/lib/openrouter/models";
import {
  isMissingRelationInSchemaCacheError,
  isMissingTableError,
} from "@/lib/supabase/errors";
import { createAdminClient } from "@/lib/supabase/admin";

type AgentRunContextRow = {
  id: string;
  key: string;
  name: string;
  required_modules: unknown;
};

type EntitlementRow = {
  id: string;
  status: string;
};

type UserAgentOverrideRow = {
  is_enabled: boolean;
};

type ModuleRow = {
  id: string;
};

type KnowledgeFileRow = {
  module_id: string | null;
};

type AgentRunRow = {
  id: string;
};

const CODE = "agent_run_service";

export function isAgentRunServiceError(error: unknown): error is DomainError {
  return isDomainErrorWithCode(error, CODE);
}

function runError(message: string): never {
  throw new DomainError(CODE, message);
}

async function getAgentRunContext(agentKey: CatalogAgentKey) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("agents")
    .select("id, key, name, required_modules")
    .eq("key", agentKey)
    .eq("is_active", true)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data as AgentRunContextRow | null;
}

async function getAgentEntitlement({
  brandId,
  agentId,
}: {
  brandId: string;
  agentId: string;
}) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("agent_entitlements")
    .select("id, status")
    .eq("brand_id", brandId)
    .eq("agent_id", agentId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data as EntitlementRow | null;
}

async function getUserAgentAccessOverride({
  brandId,
  userId,
  agentId,
}: {
  brandId: string;
  userId: string;
  agentId: string;
}) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("user_agent_overrides")
    .select("is_enabled")
    .eq("brand_id", brandId)
    .eq("user_id", userId)
    .eq("agent_id", agentId)
    .maybeSingle();

  if (
    error &&
    !isMissingTableError(error) &&
    !isMissingRelationInSchemaCacheError(error)
  ) {
    throw error;
  }

  if (error) {
    return true;
  }

  if (!data) return null;

  return (data as UserAgentOverrideRow).is_enabled;
}

async function getSyncedModuleIdsForRequiredModules({
  brandId,
  requiredModuleTypes,
}: {
  brandId: string;
  requiredModuleTypes: string[];
}) {
  if (requiredModuleTypes.length === 0) {
    return [];
  }

  const admin = createAdminClient();
  const { data: modulesData, error: modulesError } = await admin
    .from("brand_modules")
    .select("id")
    .eq("brand_id", brandId)
    .in("module_type", requiredModuleTypes);

  if (modulesError) {
    throw modulesError;
  }

  const moduleIds = ((modulesData ?? []) as ModuleRow[]).map(
    (module) => module.id,
  );

  if (moduleIds.length === 0) {
    return [];
  }

  const { data: knowledgeData, error: knowledgeError } = await admin
    .from("knowledge_files")
    .select("module_id")
    .eq("brand_id", brandId)
    .eq("rag_status", "RAG_SYNCED")
    .in("module_id", moduleIds);

  if (knowledgeError) {
    throw knowledgeError;
  }

  return Array.from(
    new Set(
      ((knowledgeData ?? []) as KnowledgeFileRow[])
        .map((row) => row.module_id)
        .filter((moduleId): moduleId is string => Boolean(moduleId)),
    ),
  );
}

async function resolveKnowledgeModuleScope({
  brandId,
  requiredModules,
}: {
  brandId: string;
  requiredModules: unknown;
}): Promise<AgentKnowledgeModuleScope> {
  const requiredModuleTypes = parseRequiredModuleTypes(requiredModules);
  const syncedModuleIds = await getSyncedModuleIdsForRequiredModules({
    brandId,
    requiredModuleTypes,
  });

  if (requiredModuleTypes.length > 0 && syncedModuleIds.length === 0) {
    runError(
      "No synced knowledge files are available for this agent's mapped modules.",
    );
  }

  return buildAgentKnowledgeModuleScope({
    requiredModuleTypes,
    syncedModuleIds,
  });
}

const agentRunSentAt = new AsyncLocalStorage<string>();
const chatAttachmentStore = new AsyncLocalStorage<
  ReturnType<typeof chatAttachmentStills>
>();
const chatAttachmentFileStore = new AsyncLocalStorage<ChatImageAttachment[]>();

function withChatAttachments<T extends { id: string }>(stills: T[], limit: number) {
  const attached = (chatAttachmentStore.getStore() ?? []) as unknown as T[];
  if (attached.length === 0) return stills.slice(0, limit);
  const ids = new Set(attached.map((item) => item.id));
  return [...attached, ...stills.filter((item) => !ids.has(item.id))].slice(0, limit);
}

function withReferenceGenerationNote(prompt: string, ids: string[]) {
  if (/Send these images to the generator as references|Send the supplied images to the generator as references/.test(prompt)) {
    return prompt;
  }
  return `${prompt.trim()}\n\n${referenceGenerationNote(ids)}`;
}

function promptWithChatAttachments(prompt: string) {
  const attached = chatAttachmentStore.getStore() ?? [];
  if (attached.length === 0 || prompt.includes("Attached image @")) return prompt;
  const note = attached
    .map((item) => `Attached image @${item.id}. ${chatStillInstruction(item.id)}`)
    .join("\n");
  return `${prompt.trim()}\n\n${note}\n${skillReferenceFidelity}`;
}

async function chatPreviewDataUrls(prompt: string) {
  const attached = chatAttachmentStore.getStore() ?? [];
  if (attached.length === 0 || userConfirmedDeliverable(visibleChatPrompt(prompt))) {
    return [];
  }
  try {
    const { default: sharp } = await import("sharp");
    const previews: string[] = [];
    for (const item of attached.slice(0, 2)) {
      const encoded = item.source.match(
        /^data:image\/(?:png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/,
      )?.[1];
      if (!encoded) continue;
      const jpeg = await sharp(Buffer.from(encoded, "base64"))
        .rotate()
        .resize({ width: 480, height: 480, fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 68 })
        .toBuffer();
      previews.push(`data:image/jpeg;base64,${jpeg.toString("base64")}`);
    }
    return previews;
  } catch {
    return [];
  }
}

function bindableSentAt(value?: string | null) {
  return parseSentAt(value) ?? new Date().toISOString();
}

async function insertAgentRun({
  brandId,
  agentId,
  userId,
  agentKey,
  prompt,
  answer,
  responseId,
  model,
  retrievedSources,
  moduleScope,
  latencyMs,
  outputExtras,
  outputLanguage,
  vipSkillKey,
  hidePrompt = false,
  editImagePath = "",
}: {
  brandId: string;
  agentId: string;
  userId: string;
  agentKey: CatalogAgentKey;
  prompt: string;
  answer: string;
  responseId: string;
  model: string;
  retrievedSources: unknown[];
  moduleScope: AgentKnowledgeModuleScope;
  latencyMs: number;
  outputExtras?: Record<string, unknown>;
  outputLanguage: ResolvedUserFacingLanguage;
  vipSkillKey?: string | null;
  hidePrompt?: boolean;
  editImagePath?: string;
}) {
  const admin = createAdminClient();
  const chatPreviews = await chatPreviewDataUrls(prompt);
  const { data, error } = await admin
    .from("agent_runs")
    .insert({
      brand_id: brandId,
      agent_id: agentId,
      user_id: userId,
      input: {
        prompt,
        agent_key: agentKey,
        ...(chatPreviews.length > 0 ? { chat_previews: chatPreviews } : {}),
        required_modules: moduleScope.requiredModuleTypes,
        filtered_module_ids: moduleScope.filteredModuleIds,
        output_locale: outputLanguage.locale,
        text_direction: outputLanguage.textDirection,
        locale_source: outputLanguage.source,
        ...(vipSkillKey ? { vip_skill_key: vipSkillKey } : {}),
        ...(hidePrompt ? { prompt_hidden: true } : {}),
        ...(editImagePath ? { edit_image_path: editImagePath } : {}),
        ...(agentRunSentAt.getStore()
          ? { sent_at: agentRunSentAt.getStore() }
          : {}),
      },
      output: {
        answer,
        response_id: responseId,
        output_locale: outputLanguage.locale,
        text_direction: outputLanguage.textDirection,
        locale_source: outputLanguage.source,
        ...(outputExtras ?? {}),
      },
      provider: agentRunProvider,
      model,
      retrieved_sources: retrievedSources,
      cost: null,
      latency_ms: latencyMs,
    })
    .select("id")
    .single();

  if (error) {
    throw error;
  }

  return (data as AgentRunRow).id;
}

export async function getBrandModelDefaults(brandId: string): Promise<{
  text: TextModelId;
  image: ImageModelId;
}> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("brands")
    .select("default_text_model, default_image_model")
    .eq("id", brandId)
    .maybeSingle<{
      default_text_model: string | null;
      default_image_model: string | null;
    }>();
  return {
    text: readLlmModel(),
    image:
      data?.default_image_model && isImageModelId(data.default_image_model)
        ? data.default_image_model
        : configuredImageModel(),
  };
}

async function insertAgentRunAudit({
  profile,
  brandId,
  agentId,
  agentKey,
  runId,
  model,
}: {
  profile: UserProfile;
  brandId: string;
  agentId: string;
  agentKey: CatalogAgentKey;
  runId: string;
  model: string;
}) {
  const metadata = toAgentRunAuditMetadata({
    brandId,
    agentId,
    agentKey,
    runId,
    userId: profile.id,
    model,
  });
  await logAudit({
    actorUserId: profile.id,
    actorRole: profile.global_role,
    brandId,
    action: "agent_run_created",
    entityType: "agent_run",
    entityId: runId,
    before: null,
    after: metadata,
  });
}

function repeatsOpenedTurn(
  prompt: string,
  priorTurns: Array<{ prompt: string }>,
) {
  const previous = priorTurns.at(-1)?.prompt.trim() ?? "";
  const current = prompt.trim();
  return Boolean(current) && previous === current;
}

function userSelectionText(priorTurns: SkillConversationTurn[], prompt: string) {
  return [...priorTurns.map((turn) => turn.prompt), prompt]
    .map((part) => part.trim())
    .filter(Boolean)
    .join("\n");
}

function videoExceptionFor(brandName: string, vipSkillKey?: string | null) {
  return skillVideoExceptionFor({ brandName, vipSkillKey });
}

function promptForLatestCast(
  optimizedPrompt: string,
  priorTurns: SkillConversationTurn[],
  prompt: string,
  names: string[],
) {
  const latest = [...priorTurns].reverse().find((turn) => turn.answer.trim());
  return alignPromptToCurrentCast({
    prompt: optimizedPrompt,
    scene: latest ? presentUserQuestion(latest.answer) : "",
    userMessages: [...priorTurns.map((turn) => turn.prompt), prompt],
    names,
  });
}

function generationUserMessages(
  prompt: string,
  priorTurns: SkillConversationTurn[],
) {
  return [...priorTurns.map((turn) => turn.prompt), prompt];
}

function linesForArtworkLanguage(
  lines: string[],
  language: "fa" | "en" | null,
) {
  if (!language) return lines;
  const persian = (line: string) => /[\u0600-\u06FF]/.test(line);
  return lines.filter((line) => (language === "fa" ? persian(line) : !persian(line)));
}

function readyGenerationPrompt(prompt: string, messages: string[]) {
  const { language } = readGenerationReadiness(messages);
  if (!language) return prompt;
  return applyArtworkLanguage(prompt, language);
}

function promptForChosenSubjects(
  optimizedPrompt: string,
  userSelection: string,
  stills: Array<{ id?: string; role?: string }>,
  requestText = "",
  fontLine = "",
  rosterProducts: string[] = [],
) {
  const productNames = [
    ...rosterProducts,
    ...stills.flatMap((still) =>
      still.role === "product" && still.id ? [still.id] : [],
    ),
  ];
  const sceneText = `${userSelection}\n${optimizedPrompt}`;
  const aligned = alignPromptToChosenProducts(
    optimizedPrompt,
    userSelection,
    productNames,
  );
  const subjectLock = [
    chosenGenerationLock(userSelection, stills, `${requestText}\n${optimizedPrompt}`),
    requestedProductInstruction(sceneText, productNames),
  ]
    .filter(Boolean)
    .join("\n");
  const presented = applyPresentationChanges(
    applyDesignMockup(aligned, requestText),
    requestText,
  );
  const withProducts = subjectLock.includes(productFidelityLock)
    ? subjectLock
    : [subjectLock, productFidelityLock].filter(Boolean).join("\n");
  const lock = withProducts.includes(logoOnceLock)
    ? withProducts
    : [withProducts, logoOnceLock].filter(Boolean).join("\n");
  return assembleGenerationPrompt({
    presented,
    lock,
    fontLine,
  });
}

function brandSkillCalled(answer: string): CatalogAgentKey | null {
  const name = skillCallName(answer)?.toLowerCase();
  if (!name) return null;
  return (
    catalogAgentDefinitions.find((agent) => agent.name.toLowerCase() === name)
      ?.key ?? null
  );
}

function pluginRuntimeKey(runtimeAgentKey?: string): CatalogAgentKey {
  return runtimeAgentKey && isCatalogAgentKey(runtimeAgentKey)
    ? runtimeAgentKey
    : "SECURE_CHAT";
}

async function brandChatCallableSkills(brandId: string) {
  const skills = await listBrandChatSkills(brandId);
  return skills.map(
    (skill): CallableBrandSkill => ({
      key: skill.key,
      name: skill.name,
      pluginKey: skill.pluginKey,
      runtimeAgentKey: skill.runtimeAgentKey,
      aliases: [skill.service, skill.name, skill.key.replaceAll("_", " ")],
    }),
  );
}

async function answerFromRelatedPlugin({
  answer,
  brandId,
  brandName,
  prompt,
  moduleScope,
  priorTurns,
  textModel,
  vipSkillKey,
  studio = false,
}: {
  answer: string;
  brandId: string;
  brandName: string;
  prompt: string;
  moduleScope: AgentKnowledgeModuleScope;
  priorTurns: SkillConversationTurn[];
  textModel: TextModelId;
  vipSkillKey?: string | null;
  studio?: boolean;
}) {
  const requested = skillCallName(answer);
  if (!requested || brandSkillCalled(answer)) return null;
  const match = matchCallableSkill(
    requested,
    await relatedBrandSkills(brandId, vipSkillKey),
  );
  if (!match) return null;
  const helped = await createAgentRunResponse({
    agentKey: pluginRuntimeKey(match.runtimeAgentKey),
    prompt: studio
      ? studioPluginHelpPrompt(prompt, match.name)
      : skillHelpPrompt(prompt, match.name),
    brandId,
    brandName,
    moduleScope,
    priorTurns,
    model: textModel,
    vipSkillKey: match.key,
    purpose: "helper",
  });
  if (!helped.answer.trim()) return null;
  return helped;
}

async function answerNamedCopywriter({
  profile,
  brandId,
  brandName,
  agent,
  agentKey,
  prompt,
  moduleScope,
  textModel,
  priorTurns,
  vipSkillKey,
  brandChat,
}: {
  profile: UserProfile;
  brandId: string;
  brandName: string;
  agent: AgentRunContextRow;
  agentKey: CatalogAgentKey;
  prompt: string;
  moduleScope: AgentKnowledgeModuleScope;
  textModel: TextModelId;
  priorTurns: SkillConversationTurn[];
  vipSkillKey?: string | null;
  brandChat: boolean;
}) {
  const related = await relatedBrandSkills(brandId, vipSkillKey);
  const matched = matchSkillRole("copywriter", related);
  const helped = await createAgentRunResponse({
    agentKey: pluginRuntimeKey(matched?.runtimeAgentKey),
    prompt: copywriterChatPrompt(prompt, matched?.name),
    brandId,
    brandName,
    moduleScope,
    priorTurns,
    model: textModel,
    vipSkillKey: matched?.key ?? vipSkillKey,
    purpose: "conversation",
    studio: brandChat,
    withBrain: true,
  });
  const helpedText = helped.answer.replace(/\u200c/g, "").replace(/ي/g, "ی").trim();
  if (
    !helped.answer.trim() ||
    /^(?:تایید می\s*کنید|do you confirm)[?؟.]*$/i.test(helpedText)
  ) {
    return null;
  }
  return withRunUsageReservation({
    brandId,
    kind: "TEXT" as const,
    operation: async (reservation) => {
      const usageId = await recordRunUsage({
        reservation,
        kind: "TEXT",
        model: helped.usage.model,
        promptTokens: helped.usage.promptTokens,
        completionTokens: helped.usage.completionTokens,
        costCents: helped.usage.costCents,
      });
      const runId = await insertAgentRun({
        brandId,
        agentId: agent.id,
        userId: profile.id,
        agentKey,
        vipSkillKey: matched?.key ?? vipSkillKey,
        prompt,
        answer: helped.answer,
        responseId: helped.responseId,
        model: helped.usage.model,
        retrievedSources: helped.retrievedSources,
        moduleScope,
        latencyMs: 0,
        outputLanguage: helped.outputLanguage,
      });
      await attachRunUsage({ runId, usageIds: [usageId] });
      await insertAgentRunAudit({
        profile,
        brandId,
        agentId: agent.id,
        agentKey,
        runId,
        model: helped.usage.model,
      });
      return {
        runId,
        answer: withCopywriterConfirmation(helped.answer, prompt),
        sources: helped.displaySources,
        model: helped.usage.model,
        outcome: "complete" as const,
        routedSkillKey: matched?.key ?? vipSkillKey ?? undefined,
      };
    },
  });
}

function visibleSkillReply(answer: string, request: string) {
  if (!isSkillCallReply(answer)) return answer.trim();
  return /[\u0600-\u06FF]/.test(request)
    ? "این مهارت در همین پلاگین در دسترس نیست."
    : "That skill is not available in this plugin.";
}

function visualPromptFromReply(
  catalogKey: "IMAGE_GENERATOR" | "VIDEO_GENERATOR",
  answer: string,
) {
  const ready =
    catalogKey === "VIDEO_GENERATOR"
      ? readyVideoPrompt(answer)
      : readyImagePrompt(answer);
  return ready || deliveredVisualPrompt(answer);
}

async function produceApprovedCreativeBrief({
  catalogKey,
  brandId,
  brandName,
  prompt,
  priorTurns,
  vipSkillKey,
  brandContext,
  standalone,
  textModel,
}: {
  catalogKey: "IMAGE_GENERATOR" | "VIDEO_GENERATOR";
  brandId: string;
  brandName: string;
  prompt: string;
  priorTurns: SkillConversationTurn[];
  vipSkillKey?: string | null;
  brandContext: string;
  standalone: boolean;
  textModel?: TextModelId;
}) {
  const seed = briefProductionSeed(priorTurns);
  if (!seed) return null;
  const marker = catalogKey === "VIDEO_GENERATOR" ? "VIDEO" : "PROMPT";
  const produced = await withRunUsageReservation({
    brandId,
    kind: "TEXT" as const,
    operation: async (reservation) => {
      const result = await openAISkillConversation({
        catalogKey,
        brandId,
        brandName,
        prompt: skillProductionPrompt(
          prompt,
          "Approved creative brief",
          seed,
          marker,
        ),
        priorTurns,
        vipSkillKey,
        brandContext,
        standalone,
        purpose: "produce",
        textModel,
      });
      const usageId = await recordRunUsage({
        reservation,
        kind: "TEXT",
        model: result.model,
        promptTokens: result.promptTokens,
        completionTokens: result.completionTokens,
        costCents: result.costCents,
      });
      return { ...result, usageId };
    },
  });
  return {
    reply: produced.text.trim(),
    generationPrompt: visualPromptFromReply(catalogKey, produced.text),
    usageId: produced.usageId,
  };
}

async function finishRelatedSkillReply({
  reply,
  catalogKey,
  brandId,
  brandName,
  prompt,
  moduleScope,
  priorTurns,
  textModel,
  vipSkillKey,
  brandContext,
  standalone,
}: {
  reply: string;
  catalogKey: "IMAGE_GENERATOR" | "VIDEO_GENERATOR";
  brandId: string;
  brandName: string;
  prompt: string;
  moduleScope: AgentKnowledgeModuleScope;
  priorTurns: SkillConversationTurn[];
  textModel: TextModelId;
  vipSkillKey?: string | null;
  brandContext: string;
  standalone: boolean;
}) {
  const helped = await answerFromRelatedPlugin({
    answer: reply,
    brandId,
    brandName,
    prompt,
    moduleScope,
    priorTurns,
    textModel,
    vipSkillKey,
  });
  if (!helped?.answer.trim()) {
    return {
      reply: skillCallName(reply) ? visibleSkillReply(reply, prompt) : reply,
      generationPrompt: visualPromptFromReply(catalogKey, reply),
      extraUsageIds: [] as string[],
      retrievedSources: null as unknown[] | null,
    };
  }
  const helpUsageId = await withRunUsageReservation({
    brandId,
    kind: "TEXT" as const,
    operation: async (reservation) =>
      recordRunUsage({
        reservation,
        kind: "TEXT",
        model: helped.usage.model,
        promptTokens: helped.usage.promptTokens,
        completionTokens: helped.usage.completionTokens,
        costCents: helped.usage.costCents,
      }),
  });
  const helpText = isSkillCallReply(helped.answer) ? "" : helped.answer.trim();
  if (helpText && /copy[\s_-]*writ|کپی\s*رایت/i.test(skillCallName(reply) ?? "")) {
    return {
      reply: withCopywriterConfirmation(helpText, prompt),
      generationPrompt: null,
      extraUsageIds: [helpUsageId],
      retrievedSources: helped.retrievedSources,
    };
  }
  if (helpText) {
    const continued = await withRunUsageReservation({
      brandId,
      kind: "TEXT" as const,
      operation: async (reservation) => {
        const result = await openAISkillConversation({
          catalogKey,
          brandId,
          brandName,
          prompt: studioPluginContinuePrompt(
            prompt,
            skillCallName(reply) ?? "that skill",
            helpText,
          ),
          priorTurns,
          vipSkillKey,
          brandContext,
          standalone,
          textModel,
        });
        const usageId = await recordRunUsage({
          reservation,
          kind: "TEXT",
          model: result.model,
          promptTokens: result.promptTokens,
          completionTokens: result.completionTokens,
          costCents: result.costCents,
        });
        return { ...result, usageId };
      },
    });
    const continuedReply = continued.text.trim();
    if (continuedReply && !isSkillCallReply(continuedReply)) {
      const generationPrompt = visualPromptFromReply(catalogKey, continuedReply);
      return {
        reply: generationPrompt
          ? continuedReply
          : withCopyNextStep(
              continuedReply,
              prompt,
              catalogKey === "VIDEO_GENERATOR" ? "video" : "image",
              priorTurns.map((turn) => turn.prompt).join("\n"),
            ),
        generationPrompt,
        extraUsageIds: [helpUsageId, continued.usageId],
        retrievedSources: helped.retrievedSources,
      };
    }
  }
  if (helpText && isCopyDraft(helpText)) {
    return {
      reply: withCopyNextStep(
        helpText,
        prompt,
        catalogKey === "VIDEO_GENERATOR" ? "video" : "image",
        priorTurns.map((turn) => turn.prompt).join("\n"),
      ),
      generationPrompt: null,
      extraUsageIds: [helpUsageId],
      retrievedSources: helped.retrievedSources,
    };
  }
  if (!helpText || !userAskedToGenerate(prompt)) {
    return {
      reply: helpText || visibleSkillReply(reply, prompt),
      generationPrompt: null,
      extraUsageIds: [helpUsageId],
      retrievedSources: helped.retrievedSources,
    };
  }
  const produced = await withRunUsageReservation({
    brandId,
    kind: "TEXT" as const,
    operation: async (reservation) => {
      const result = await openAISkillConversation({
        catalogKey,
        brandId,
        brandName,
        prompt: skillProductionPrompt(
          prompt,
          skillCallName(reply) ?? "that skill",
          helpText,
          catalogKey === "VIDEO_GENERATOR" ? "VIDEO" : "PROMPT",
        ),
        priorTurns,
        vipSkillKey,
        brandContext,
        standalone,
        purpose: "produce",
        textModel,
      });
      const usageId = await recordRunUsage({
        reservation,
        kind: "TEXT",
        model: result.model,
        promptTokens: result.promptTokens,
        completionTokens: result.completionTokens,
        costCents: result.costCents,
      });
      return { ...result, usageId };
    },
  });
  return {
    reply: isSkillCallReply(produced.text) ? helpText : produced.text.trim(),
    generationPrompt: visualPromptFromReply(catalogKey, produced.text),
    extraUsageIds: [helpUsageId, produced.usageId],
    retrievedSources: helped.retrievedSources,
  };
}

async function rosterChoiceLists({
  brandId,
  brandName,
  vipSkillKey,
}: {
  brandId: string;
  brandName?: string;
  vipSkillKey?: string | null;
}) {
  if (vipSkillKey) {
    return rosterListsForContext({
      skillFeed: vipSkillPackageFeed(vipSkillKey),
      isolated: true,
    });
  }
  let brandRoster = "";
  try {
    brandRoster = await resolveBrandVisualRoster({
      brandId,
      brandName,
    });
  } catch (error) {
    if (
      !isMissingTableError(error) &&
      !isMissingRelationInSchemaCacheError(error)
    ) {
      throw error;
    }
  }
  return rosterListsForContext({ brandRoster, isolated: false });
}

function allowsVisualRoster(vipSkillKey?: string | null) {
  const key = vipSkillKey ?? "";
  if (/campaign|copywriter|knowledge/i.test(key)) return false;
  return true;
}

async function withExistingChoiceButtons(
  answer: string,
  {
    brandId,
    brandName,
    vipSkillKey,
    userText = "",
  }: {
    brandId: string;
    brandName?: string;
    vipSkillKey?: string | null;
    userText?: string;
  },
) {
  if (!chatItemSuggestionsEnabled()) return answer;
  const lists = await rosterChoiceLists({ brandId, brandName, vipSkillKey });
  const held = allowsVisualRoster(vipSkillKey)
    ? holdForRosterChoice(answer, userText, lists)
    : answer;
  return attachKnownChoiceOptions(held, lists);
}

function markedVideoPrompt(answer: string) {
  return readyVideoPrompt(answer);
}

function markedImagePrompt(answer: string) {
  return readyImagePrompt(answer);
}

async function saveCampaignDocument({
  profile,
  brandId,
  agent,
  agentKey,
  prompt,
  moduleScope,
  textModel,
  vipSkillKey,
  document,
  title,
  language,
}: {
  profile: UserProfile;
  brandId: string;
  agent: AgentRunContextRow;
  agentKey: CatalogAgentKey;
  prompt: string;
  moduleScope: AgentKnowledgeModuleScope;
  textModel: TextModelId;
  vipSkillKey?: string | null;
  document: string;
  title?: string;
  language?: "fa" | "en";
}): Promise<AgentRunResult> {
  const outputLanguage = resolveUserFacingLanguage({
    currentRequest:
      language === "fa" ? "یک فایل" : language === "en" ? "A file" : prompt,
  });
  const fileLanguage = language ?? outputLanguage.languageCode;
  const notice =
    fileLanguage === "fa"
      ? "فایل برای دانلود آماده است."
      : "The file is ready to download.";
  const answer = chatTextWithDownloadNotice(document, notice);
  const fileHtml = asDownloadableHtml(
    withoutCopyNextStep(document),
    title,
    fileLanguage,
  );
  const runId = await insertAgentRun({
    brandId,
    agentId: agent.id,
    userId: profile.id,
    agentKey,
    prompt,
    answer,
    responseId: `campaign-file-${Date.now()}`,
    model: textModel,
    retrievedSources: [],
    moduleScope,
    latencyMs: 0,
    outputExtras: { file_html: fileHtml },
    outputLanguage,
    vipSkillKey,
  });
  await insertAgentRunAudit({
    profile,
    brandId,
    agentId: agent.id,
    agentKey,
    runId,
    model: textModel,
  });
  await storeGeneratedDocument({ brandId, runId, html: fileHtml });
  return {
    runId,
    answer,
    sources: [],
    model: textModel,
    fileHtml,
    outcome: "complete",
  };
}

async function storePublicationPack({
  brandId,
  runId,
  brief,
  imagePng,
}: {
  brandId: string;
  runId: string;
  brief: string;
  imagePng: Buffer;
}) {
  const brochure = brochureFromPublication(brief);
  const pdfPath = `${brandId}/${runId}/brochure.pdf`;
  const pptxPath = `${brandId}/${runId}/brochure.pptx`;
  await uploadAgentBinary({
    storagePath: pdfPath,
    bytes: await buildPrintBrochurePdf({ brochure, imageBytes: imagePng }),
    contentType: "application/pdf",
  });
  await uploadAgentBinary({
    storagePath: pptxPath,
    bytes: await buildEditableBrochurePptx({ brochure }),
    contentType:
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  });
  return [
    { kind: "pdf" as const, path: pdfPath, label: "Print brochure" },
    { kind: "pptx" as const, path: pptxPath, label: "Editable presentation" },
  ];
}

async function storeGeneratedDocument({
  brandId,
  runId,
  html,
}: {
  brandId: string;
  runId: string;
  html: string;
}) {
  const storagePath = agentDocumentStoragePath(brandId, runId);
  await uploadAgentDocumentHtml({ storagePath, html });
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("agent_runs")
    .select("output")
    .eq("id", runId)
    .single();
  if (error) throw error;
  const output =
    data?.output && typeof data.output === "object" && !Array.isArray(data.output)
      ? data.output
      : {};
  const { error: updateError } = await admin
    .from("agent_runs")
    .update({
      output: {
        ...output,
        file_path: storagePath,
        file_bucket: agentImagesBucket,
      },
    })
    .eq("id", runId);
  if (updateError) throw updateError;
}

export async function runCatalogAgent({
  profile,
  agentKey,
  prompt,
  textModelOverride,
  imageModelOverride,
  videoModelOverride,
  videoQualityOverride,
  videoDurationOverride,
  videoAspectRatioOverride,
  aspectRatioOverride,
  skillPhase,
  resolvedPrompt,
  excludeRunIds = [],
  chatSince,
  vipSkillKey,
  editImagePath: requestedEditPath = "",
  editRegions = [],
  brandChat = false,
  sentAt,
  chatAttachments = [],
}: {
  profile: UserProfile;
  agentKey: CatalogAgentKey;
  prompt: string;
  textModelOverride?: TextModelId | null;
  imageModelOverride?: ImageModelId | null;
  videoModelOverride?: VideoModelId | null;
  videoQualityOverride?: VideoQualityId | null;
  videoDurationOverride?: number | null;
  videoAspectRatioOverride?: VideoAspectRatioId | null;
  aspectRatioOverride?: Exclude<ImageAspectRatioId, "auto"> | null;
  skillPhase?: "resolve" | "generate";
  resolvedPrompt?: string;
  excludeRunIds?: string[];
  chatSince?: string | null;
  vipSkillKey?: string | null;
  editImagePath?: string | null;
  editRegions?: ImageEditRegion[];
  agentRuntime?: SkillAgentRuntime;
  brandChat?: boolean;
  sentAt?: string | null;
  chatAttachments?: ChatImageAttachment[];
}): Promise<AgentRunResult> {
  const boundSentAt = bindableSentAt(sentAt);
  if (agentRunSentAt.getStore() !== boundSentAt) {
    const attached = chatAttachmentStills(chatAttachments ?? []);
    return agentRunSentAt.run(boundSentAt, () =>
      chatAttachmentFileStore.run(chatAttachments ?? [], () =>
      chatAttachmentStore.run(attached, () =>
        runCatalogAgent({
          profile,
          agentKey,
          prompt,
          textModelOverride,
          imageModelOverride,
          videoModelOverride,
          videoQualityOverride,
          videoDurationOverride,
          videoAspectRatioOverride,
          aspectRatioOverride,
          skillPhase,
          resolvedPrompt,
          excludeRunIds,
          chatSince,
          vipSkillKey,
          editImagePath: requestedEditPath,
          editRegions,
          brandChat,
          sentAt: boundSentAt,
          chatAttachments,
        }),
      ),
      ),
    );
  }
  const startedAt = Date.now();
  const normalizedAgentKey = catalogAgentKeyFromRoute(agentKey) ?? agentKey;
  const [brainWorkspace, agent] = await Promise.all([
    getBrandBrainWorkspace(profile.id),
    getAgentRunContext(normalizedAgentKey),
  ]);

  if (!brainWorkspace.access) {
    runError("Active brand access is required to run agents.");
  }

  // #region agent log
  fetch("http://127.0.0.1:7266/ingest/e14750c6-6504-4dcf-a78c-0c10091b20e9", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Debug-Session-Id": "9e781c",
    },
    body: JSON.stringify({
      sessionId: "9e781c",
      runId: "pre-fix",
      hypothesisId: "H1-H5",
      location: "features/agents/runs/services.ts:runCatalogAgent",
      message: "agent run role gate",
      data: {
        agentKey: normalizedAgentKey,
        profileSuffix: profile.id.slice(-6),
        globalRole: profile.global_role,
        membershipRole: brainWorkspace.access.membershipRole,
        roleLength: brainWorkspace.access.membershipRole?.length ?? 0,
        canActivate: canActivateAgentRole(brainWorkspace.access.membershipRole),
        brandSuffix: brainWorkspace.access.brandId.slice(-6),
        vipSkillKey: vipSkillKey ?? null,
      },
      timestamp: Date.now(),
    }),
  }).catch(() => {});
  // #endregion
  if (!canActivateAgentRole(brainWorkspace.access.membershipRole)) {
    runError("Only Owners and Executive Managers can run agents.");
  }

  const vipLine = Boolean(
    (
      await resolveRuntimeSkillPrompt({
        agentKey: normalizedAgentKey,
        brandId: brainWorkspace.access.brandId,
        brandName: brainWorkspace.access.brandName,
        vipSkillKey,
      })
    )?.trim(),
  );

  if (!brainWorkspace.readiness.isReady && !vipLine) {
    runError(brainWorkspace.readiness.message);
  }

  if (!agent) {
    runError("This agent is not configured for runs.");
  }

  const isEnabledForUser = await getUserAgentAccessOverride({
    brandId: brainWorkspace.access.brandId,
    userId: profile.id,
    agentId: agent.id,
  });

  if (isEnabledForUser === false || (isEnabledForUser == null && !vipLine)) {
    runError("This agent is disabled for your user by platform admin.");
  }

  // Per-user admin access is the controlling gate for catalog agents.
  // Entitlements are still read for legacy compatibility and auditing, but they
  // no longer block runs once a platform owner explicitly enables the agent.
  await getAgentEntitlement({
    brandId: brainWorkspace.access.brandId,
    agentId: agent.id,
  });

  const brandId = brainWorkspace.access.brandId;
  const brandName = brainWorkspace.access.brandName;
  const moduleScope = await resolveKnowledgeModuleScope({
    brandId,
    requiredModules: agent.required_modules,
  });

  const defaults = await getBrandModelDefaults(brandId);
  const textModel: TextModelId = textModelOverride ?? defaults.text;
  const imageModel: ImageModelId = imageModelOverride ?? configuredImageModel();
  const videoModel: VideoModelId = coerceVideoModel(
    videoModelOverride ?? configuredVideoModel(),
  );
  const videoQuality: VideoQualityId = coerceVideoQuality(
    videoQualityOverride ?? readDefaultVideoQuality(),
    videoModel,
  );
  const videoDurationSeconds = coerceVideoDurationSeconds(
    videoDurationOverride ?? DEFAULT_VIDEO_DURATION_SECONDS,
    videoModel,
  );
  const videoAspectRatio = coerceVideoAspectRatio(
    videoAspectRatioOverride ?? DEFAULT_VIDEO_ASPECT_RATIO,
    videoModel,
  );
  const contextSince = chatContextSince(chatSince);
  const priorTurns = await listRecentAgentTurns({
    brandId,
    agentId: agent.id,
    userId: profile.id,
    excludeRunIds,
    chatSince: contextSince,
    vipSkillKey: brandChat ? null : vipSkillKey,
    brandChat,
  });

  const rawEditPath = requestedEditPath?.trim() ?? "";
  const selectedEditPath = parseOwnedAgentMediaPath(rawEditPath, brandId)
    ? rawEditPath
    : "";
  const latestSkillAnswer =
    [...priorTurns].reverse().find((turn) => turn.answer.trim())?.answer ?? "";
  const approvedCopy = copywriterCopyToBuild(latestSkillAnswer);
  if (approvedCopy && isCopywriterGenerateRequest(prompt)) {
    const related = await relatedBrandSkills(brandId, vipSkillKey);
    const imageSkill = matchSkillRole("image", related);
    const scene = imageBuildPrompt(approvedCopy);
    const buildMessages = generationUserMessages(prompt, priorTurns);
    const copyScenario = visualScenarioHold({
      kind: "image",
      skillKey: imageSkill?.key ?? "IMAGE_GENERATOR",
      currentPrompt: prompt,
      priorTurns,
      reply: latestSkillAnswer,
      productionText: scene,
    });
    if (copyScenario) {
      return completeClarifyingQuestionRun({
        profile,
        brandId,
        agent,
        agentKey: "IMAGE_GENERATOR",
        vipSkillKey: imageSkill?.key ?? vipSkillKey,
        prompt,
        question: copyScenario,
        moduleScope,
        textModel,
        retrievedSources: [],
        latencyMs: 0,
        usageId: "",
      });
    }
    const buildHold =
      skillPhase === "generate"
        ? null
        : generationHoldQuestion(buildMessages, "image");
    if (buildHold) {
      return completeClarifyingQuestionRun({
        profile,
        brandId,
        agent,
        agentKey: "IMAGE_GENERATOR",
        vipSkillKey: imageSkill?.key ?? vipSkillKey,
        prompt,
        question: buildHold,
        moduleScope,
        textModel,
        retrievedSources: [],
        latencyMs: 0,
        usageId: "",
      });
    }
    return runImageGeneratorAgent({
      profile,
      brandId,
      brandName,
      agent,
      agentKey: "IMAGE_GENERATOR",
      prompt,
      moduleScope,
      textModel,
      imageModel,
      aspectRatioOverride,
      priorTurns,
      skillPhase: "generate",
      resolvedPrompt: readyGenerationPrompt(scene, buildMessages),
      vipSkillKey: imageSkill?.key ?? vipSkillKey,
      excludeRunIds,
      chatSince: contextSince,
    });
  }
  if (
    isBuildCommand(prompt) &&
    refersToCopywriterWithoutCopy(latestSkillAnswer) &&
    requestedSkillRole(prompt) !== "copywriter"
  ) {
    prompt = [
      prompt,
      "The previous reply told the user to get the copy from the copywriter.",
      "The loaded skill does not name the copywriter, and the user did not ask for the copywriter.",
      "Do not mention the copywriter. Continue this skill's own next step. Do not write PROMPT: or VIDEO: until that step is done.",
    ].join("\n\n");
  }
  const build = actionForBuildCommand(prompt, priorTurns);
  if (selectedEditPath && normalizedAgentKey !== "VIDEO_GENERATOR") {
    const editMessages = generationUserMessages(prompt, priorTurns);
    return runImageGeneratorAgent({
      profile,
      brandId,
      brandName,
      agent,
      agentKey: "IMAGE_GENERATOR",
      prompt,
      moduleScope,
      textModel,
      imageModel,
      aspectRatioOverride,
      priorTurns,
      skillPhase: "generate",
      resolvedPrompt: readyGenerationPrompt(imageEditPrompt(prompt), editMessages),
      vipSkillKey,
      editImagePath: selectedEditPath,
      editRegions,
      excludeRunIds,
      chatSince: contextSince,
    });
  }
  if (
    build?.kind === "scene" &&
    buildCommandRunsImageSkill(vipSkillKey, normalizedAgentKey)
  ) {
    const buildMessages = generationUserMessages(prompt, priorTurns);
    const buildKind =
      normalizedAgentKey === "VIDEO_GENERATOR" || /video/i.test(vipSkillKey ?? "")
        ? "video"
        : "image";
    const buildScenario = visualScenarioHold({
      kind: buildKind,
      skillKey:
        vipSkillKey ??
        (buildKind === "video" ? "VIDEO_GENERATOR" : "IMAGE_GENERATOR"),
      currentPrompt: prompt,
      priorTurns,
      reply: latestSkillAnswer,
      productionText: build.prompt,
    });
    if (buildScenario) {
      const proposed =
        buildKind === "image"
          ? await draftedImageApproval({
              fallback: buildScenario,
              brandId,
              prompt,
              priorTurns,
              textModel,
            })
          : { question: buildScenario, usageId: "" };
      return completeClarifyingQuestionRun({
        profile,
        brandId,
        agent,
        agentKey: normalizedAgentKey,
        vipSkillKey,
        prompt,
        question: proposed.question,
        moduleScope,
        textModel,
        retrievedSources: [],
        latencyMs: 0,
        usageId: proposed.usageId,
      });
    }
    const buildHold =
      skillPhase === "generate"
        ? null
        : generationHoldQuestion(buildMessages, buildKind);
    if (buildHold) {
      return completeClarifyingQuestionRun({
        profile,
        brandId,
        agent,
        agentKey: normalizedAgentKey,
        vipSkillKey,
        prompt,
        question: buildHold,
        moduleScope,
        textModel,
        retrievedSources: [],
        latencyMs: 0,
        usageId: "",
      });
    }
    return runImageGeneratorAgent({
      profile,
      brandId,
      brandName,
      agent,
      agentKey: "IMAGE_GENERATOR",
      prompt,
      moduleScope,
      textModel,
      imageModel,
      aspectRatioOverride,
      priorTurns,
      skillPhase: "generate",
      resolvedPrompt: readyGenerationPrompt(build.prompt, buildMessages),
      vipSkillKey,
      excludeRunIds,
      chatSince: contextSince,
    });
  }

  if (
    requestedSkillRole(prompt) === "copywriter" &&
    inferBrandDemand(prompt) === "chat"
  ) {
    const copywriter = await answerNamedCopywriter({
      profile,
      brandId,
      brandName,
      agent,
      agentKey: normalizedAgentKey,
      prompt,
      moduleScope,
      textModel,
      priorTurns,
      vipSkillKey,
      brandChat,
    });
    if (copywriter) return copywriter;
  }

  if (normalizedAgentKey === "IMAGE_GENERATOR") {
    return runImageGeneratorAgent({
      profile,
      brandId,
      brandName,
      agent,
      agentKey: normalizedAgentKey,
      prompt,
      moduleScope,
      textModel,
      imageModel,
      aspectRatioOverride,
      priorTurns,
      skillPhase,
      resolvedPrompt,
      vipSkillKey,
      excludeRunIds,
      chatSince: contextSince,
    });
  }

  if (normalizedAgentKey === "VIDEO_GENERATOR") {
    return runVideoGeneratorAgent({
      profile,
      brandId,
      brandName,
      agent,
      agentKey: normalizedAgentKey,
      prompt,
      moduleScope,
      textModel,
      videoModel,
      videoQuality,
      videoDurationSeconds,
      videoAspectRatio,
      priorTurns,
      skillPhase,
      resolvedPrompt,
      vipSkillKey,
    });
  }

  const requestedRole = requestedSkillRole(prompt);
  if (requestedRole && requestedRole !== "copywriter") {
    const related = await relatedBrandSkills(brandId, vipSkillKey);
    const matched = matchSkillRole(requestedRole, related);
    const helped = await createAgentRunResponse({
      agentKey: pluginRuntimeKey(matched?.runtimeAgentKey),
      prompt: [
        matched
          ? skillHelpPrompt(prompt, matched.name)
          : prompt.trim(),
        "The user asked for this work now. Write that deliverable in the user's language.",
        "Use the product, audience, market, and goal already decided in this chat.",
        "Do not ask the user to confirm the brief, and do not reply with only تأیید می‌کنید.",
      ].join("\n\n"),
      brandId,
      brandName,
      moduleScope,
      priorTurns,
      model: textModel,
      vipSkillKey: matched?.key ?? vipSkillKey,
      purpose: "helper",
      studio: brandChat,
    });
    const helpedText = helped.answer.replace(/\u200c/g, "").replace(/ي/g, "ی").trim();
    if (
      helped.answer.trim() &&
      !/^(?:تایید می\s*کنید|do you confirm)[?؟.]*$/i.test(helpedText)
    ) {
      const latencyMs = 0;
      return withRunUsageReservation({
        brandId,
        kind: "TEXT",
        operation: async (reservation) => {
          const usageId = await recordRunUsage({
            reservation,
            kind: "TEXT",
            model: helped.usage.model,
            promptTokens: helped.usage.promptTokens,
            completionTokens: helped.usage.completionTokens,
            costCents: helped.usage.costCents,
          });
          const runId = await insertAgentRun({
            brandId,
            agentId: agent.id,
            userId: profile.id,
            agentKey: normalizedAgentKey,
            vipSkillKey: matched?.key ?? vipSkillKey,
            prompt,
            answer: helped.answer,
            responseId: helped.responseId,
            model: helped.usage.model,
            retrievedSources: helped.retrievedSources,
            moduleScope,
            latencyMs,
            outputLanguage: helped.outputLanguage,
          });
          await attachRunUsage({ runId, usageIds: [usageId] });
          await insertAgentRunAudit({
            profile,
            brandId,
            agentId: agent.id,
            agentKey: normalizedAgentKey,
            runId,
            model: helped.usage.model,
          });
          return {
            runId,
            answer: helped.answer,
            sources: helped.displaySources,
            model: helped.usage.model,
            outcome: "complete" as const,
            routedSkillKey: matched?.key ?? vipSkillKey ?? undefined,
          };
        },
      });
    }
  }

  const priorChat = priorTurns.map((turn) => turn.prompt).join("\n");
  const priorTranscript = currentChatTranscript(priorTurns);
  const requestedLanguage = resolveUserFacingLanguage({
    currentRequest: prompt,
    conversationText: priorChat,
  }).languageCode;
  const campaignDocument = wantsGeneratedDownload(prompt, priorTurns)
    ? approvedCampaignDocument(vipSkillKey, prompt, priorTurns)
    : null;
  if (
    campaignDocument &&
    campaignTextLanguage(campaignDocument) === requestedLanguage
  ) {
    return saveCampaignDocument({
      profile,
      brandId,
      agent,
      agentKey: normalizedAgentKey,
      prompt,
      moduleScope,
      textModel,
      vipSkillKey,
      document: campaignDocument,
      language: requestedLanguage,
    });
  }

  const socialDocument = approvedSocialDocument(
    vipSkillKey,
    prompt,
    priorTurns,
  );
  if (socialDocument) {
    return saveCampaignDocument({
      profile,
      brandId,
      agent,
      agentKey: normalizedAgentKey,
      prompt,
      moduleScope,
      textModel,
      vipSkillKey,
      document: socialDocument,
      title: socialDownloadTitle(socialDocument, requestedLanguage),
      language: requestedLanguage,
    });
  }

  const fileDocument = approvedFileDocument(vipSkillKey, prompt, priorTurns);
  if (fileDocument && campaignTextLanguage(fileDocument) === requestedLanguage) {
    return saveCampaignDocument({
      profile,
      brandId,
      agent,
      agentKey: normalizedAgentKey,
      prompt,
      moduleScope,
      textModel,
      vipSkillKey,
      document: fileDocument,
      title: sectionDocumentTitle(vipSkillKey),
      language: requestedLanguage,
    });
  }

  const publicationBuild = approvedPublicationBuild(
    vipSkillKey,
    prompt,
    priorTurns,
  );
  if (publicationBuild) {
    const sceneMessages = generationUserMessages(prompt, priorTurns);
    const sceneHold = visualScenarioHold({
      kind: "image",
      skillKey: vipSkillKey,
      currentPrompt: prompt,
      priorTurns,
      reply: publicationBuild.scene,
      productionText: publicationBuild.scene,
    });
    if (sceneHold) {
      return completeClarifyingQuestionRun({
        profile,
        brandId,
        agent,
        agentKey: normalizedAgentKey,
        vipSkillKey,
        prompt,
        question: sceneHold,
        moduleScope,
        textModel,
        retrievedSources: [],
        latencyMs: 0,
        usageId: "",
      });
    }
    if (!isProductionBrief(publicationBuild.scene)) {
      const sceneOnSheet = keepOpeningOnSheet(publicationBuild.scene, priorTurns);
      await keepCurrentChatTurn({
        profile,
        brandId,
        agent,
        agentKey: normalizedAgentKey,
        vipSkillKey,
        prompt,
        answer: sceneOnSheet,
        moduleScope,
        textModel,
        priorTurns,
      });
    }
    return {
      runId: "",
      answer: "",
      sources: [],
      model: textModel,
      outcome: "ready",
      generationPrompt: readyGenerationPrompt(
        imageBuildPrompt(publicationBuild.scene),
        sceneMessages,
      ),
    };
  }

  const publicationDocument = approvedPublicationFile(
    vipSkillKey,
    prompt,
    priorTurns,
  );
  if (publicationDocument) {
    return saveCampaignDocument({
      profile,
      brandId,
      agent,
      agentKey: normalizedAgentKey,
      prompt,
      moduleScope,
      textModel,
      vipSkillKey,
      document: publicationDocument,
      title: "Publication",
    });
  }

  let placeHtmlOnPage = false;
  let studioSkillKey = vipSkillKey ?? null;
  const campaignSkill = /campaign/i.test(vipSkillKey ?? "");
  const campaignTurn =
    campaignSkill || (brandChat && inferBrandDemand(prompt) === "campaign");
  const campaignPrompt = campaignContinuePrompt(
    vipSkillKey,
    prompt,
    priorChat,
    priorTranscript,
  );
  const socialPrompt = socialContinuePrompt(
    vipSkillKey,
    prompt,
    priorChat,
    priorTranscript,
  );
  const filePrompt = fileContinuePrompt(
    vipSkillKey,
    prompt,
    priorChat,
    priorTranscript,
  );
  const publicationPrompt = publicationContinuePrompt(
    vipSkillKey,
    prompt,
    priorTranscript,
    priorChat,
  );
  let response = await createAgentRunResponse({
    agentKey: normalizedAgentKey,
    prompt:
      campaignPrompt ??
      socialPrompt ??
      filePrompt ??
      (campaignTurn
        ? studioCampaignPrompt(prompt)
        : (publicationPrompt ?? prompt)),
    brandId,
    brandName,
    moduleScope,
    priorTurns,
    model: textModel,
    vipSkillKey,
    studio: brandChat,
  });
  let fullRetryUsed = false;
  const claimUnusableRetry = (unusable: boolean) => {
    if (!unusable || fullRetryUsed) return false;
    fullRetryUsed = true;
    return true;
  };
  if (claimUnusableRetry(campaignReplyStalled(vipSkillKey, prompt, response.answer, priorTurns))) {
    const retryPrompt =
      campaignContinueRetryPrompt(
        vipSkillKey,
        prompt,
        priorChat,
        priorTranscript,
      ) ??
      [
        prompt,
        "Do not ask a question that was already asked in this chat.",
        "Ask the next required question this skill still needs. Do not write the finished campaign until those answers are in this chat.",
        "Do not write SKILL_READ, SKILL:, PROMPT:, or VIDEO:.",
      ].join("\n\n");
    const continued = await createAgentRunResponse({
      agentKey: normalizedAgentKey,
      prompt: retryPrompt,
      brandId,
      brandName,
      moduleScope,
      priorTurns,
      model: textModel,
      vipSkillKey: studioSkillKey,
      studio: brandChat,
    });
    if (
      continued.answer.trim() &&
      !campaignReplyStalled(vipSkillKey, prompt, continued.answer, priorTurns)
    ) {
      response = continued;
    }
  }
  if (claimUnusableRetry(socialReplyStalled(vipSkillKey, prompt, response.answer))) {
    const retryPrompt =
      socialContinueRetryPrompt(
        vipSkillKey,
        prompt,
        priorChat,
        priorTranscript,
      ) ?? prompt;
    const continued = await createAgentRunResponse({
      agentKey: normalizedAgentKey,
      prompt: retryPrompt,
      brandId,
      brandName,
      moduleScope,
      priorTurns,
      model: textModel,
      vipSkillKey: studioSkillKey,
      studio: brandChat,
    });
    if (
      continued.answer.trim() &&
      !socialReplyStalled(vipSkillKey, prompt, continued.answer)
    ) {
      response = continued;
    }
  }
  if (
    claimUnusableRetry(
      publicationReplyStalled(vipSkillKey, prompt, response.answer, priorTurns),
    )
  ) {
    const retryPrompt =
      publicationContinueRetryPrompt(
        vipSkillKey,
        prompt,
        priorTranscript,
        priorChat,
      ) ??
      [
        prompt,
        "Do not ask a question that was already asked in this chat.",
        "Ask the next required publication question. Naming a poster only chooses the format.",
        "Do not hand off to the poster designer or the image generator, and do not write the finished publication, until those answers are in this chat.",
        "Do not write SKILL_READ, SKILL:, PROMPT:, or VIDEO:.",
      ].join("\n\n");
    const continued = await createAgentRunResponse({
      agentKey: normalizedAgentKey,
      prompt: retryPrompt,
      brandId,
      brandName,
      moduleScope,
      priorTurns,
      model: textModel,
      vipSkillKey: studioSkillKey,
      studio: brandChat,
    });
    if (
      continued.answer.trim() &&
      !publicationReplyStalled(
        vipSkillKey,
        prompt,
        continued.answer,
        priorTurns,
      )
    ) {
      response = continued;
    }
  }
  if (claimUnusableRetry(fileReplyStalled(vipSkillKey, prompt, response.answer))) {
    const retryPrompt = fileContinueRetryPrompt(
      vipSkillKey,
      prompt,
      priorChat,
      priorTranscript,
    );
    if (retryPrompt) {
      const continued = await createAgentRunResponse({
        agentKey: normalizedAgentKey,
        prompt: retryPrompt,
        brandId,
        brandName,
        moduleScope,
        priorTurns,
        model: textModel,
        vipSkillKey: studioSkillKey,
        studio: brandChat,
      });
      if (
        continued.answer.trim() &&
        !fileReplyStalled(vipSkillKey, prompt, continued.answer)
      ) {
        response = continued;
      }
    }
  }
  if (!fullRetryUsed && campaignTurn && isPosterIntakeQuestion(response.answer)) {
    fullRetryUsed = true;
    const campaign = await createAgentRunResponse({
      agentKey: normalizedAgentKey,
      prompt: campaignPrompt ?? studioCampaignPrompt(prompt),
      brandId,
      brandName,
      moduleScope,
      priorTurns,
      model: textModel,
      vipSkillKey: studioSkillKey,
      studio: true,
    });
    if (campaign.answer.trim() && !isPosterIntakeQuestion(campaign.answer)) {
      response = campaign;
    }
  }
  const downloadSkillKey = studioSkillKey ?? vipSkillKey ?? "";
  if (
    /campaign|copy|social|calendar|identity|knowledge|scientific|visual[\s_-]*brief|brand[\s_-]*creative|orchestrat|publication/i.test(
      downloadSkillKey,
    ) &&
    offersBareDownloadLink(response.answer)
  ) {
    placeHtmlOnPage = true;
    const alreadyWritten = downloadDocumentForPage(
      downloadSkillKey,
      response.answer,
      priorTurns.map((turn) => turn.answer),
    );
    if (!alreadyWritten && !fullRetryUsed) {
      fullRetryUsed = true;
      const continued = await createAgentRunResponse({
        agentKey: normalizedAgentKey,
        prompt: [
          prompt.trim(),
          "Write the finished document now as plain text.",
          "Do not write a download link, a URL, or a line such as دانلود کمپین.",
          "The app places the HTML file on the page so the user can open it and download it.",
          "Do not write SKILL_READ, SKILL:, PROMPT:, or VIDEO:.",
        ].join("\n\n"),
        brandId,
        brandName,
        moduleScope,
        priorTurns,
        model: textModel,
        vipSkillKey: studioSkillKey,
        studio: brandChat,
      });
      if (continued.answer.trim() && !offersBareDownloadLink(continued.answer)) {
        response = continued;
      }
    }
  }
  if (!response.answer) {
    runError("The agent did not return an answer.");
  }
  const calledSkill = brandSkillCalled(response.answer);
  if (!calledSkill) {
    if (brandChat) {
      const callable = await brandChatCallableSkills(brandId);
      for (let hop = 0; hop < 3; hop += 1) {
        const history = priorTurns
          .map((turn) => `${turn.prompt}\n${turn.answer}`)
          .join("\n");
        const settled = repeatedSettledQuestion(response.answer, history);
        let skillBody = "";
        if (settled && studioSkillKey) {
          try {
            skillBody = readVipSkillFile(studioSkillKey)?.body ?? "";
          } catch {
            skillBody = "";
          }
        }
        const requestedNames = skillCallName(response.answer)
          ? [skillCallName(response.answer) as string]
          : settled
            ? handoffSkillNames(skillBody, inferBrandDemand(prompt))
            : [];
        if (
          prematurePublicationBuild(
            studioSkillKey ?? vipSkillKey,
            prompt,
            requestedNames.join(" "),
          )
        ) {
          const continued = await createAgentRunResponse({
            agentKey: normalizedAgentKey,
            prompt: [
              prompt,
              "Naming a poster only chooses the format. Ask the next required publication question.",
              "Do not hand off to the poster designer or the image generator, and do not write the finished publication yet.",
              "Do not write SKILL:, PROMPT:, or VIDEO:.",
            ].join("\n\n"),
            brandId,
            brandName,
            moduleScope,
            priorTurns,
            model: textModel,
            vipSkillKey: studioSkillKey ?? vipSkillKey,
            studio: true,
          });
          if (continued.answer.trim()) response = continued;
          break;
        }
        if (requestedNames.length === 0) break;
        const match =
          requestedNames
            .map((name) => matchCallableSkill(name, callable))
            .find((item) => item && item.key !== studioSkillKey) ?? null;
        if (!match) {
          if (skillCallName(response.answer)) {
            const continued = await createAgentRunResponse({
              agentKey: normalizedAgentKey,
              prompt: studioOwnedWorkPrompt(
                prompt,
                skillCallName(response.answer) ?? "that skill",
              ),
              brandId,
              brandName,
              moduleScope,
              priorTurns,
              model: textModel,
              vipSkillKey: studioSkillKey,
            });
            if (continued.answer.trim()) response = continued;
            break;
          } else if (settled) {
            const settledOptions = settledQuestionOptions(
              response.answer,
              history,
            );
            const continued = await createAgentRunResponse({
              agentKey: normalizedAgentKey,
              prompt: [
                prompt,
                settledOptions.length > 0
                  ? `Already decided in this chat: ${settledOptions.join(", ")}.`
                  : "",
                "Do not ask that question again. Continue this skill's next step.",
                "If this skill's document needs another plugin skill, reply with one line only: SKILL: and that skill's exact name.",
              ]
                .filter(Boolean)
                .join("\n\n"),
              brandId,
              brandName,
              moduleScope,
              priorTurns,
              model: textModel,
              vipSkillKey: studioSkillKey,
              studio: true,
            });
            if (!continued.answer.trim()) break;
            response = continued;
            if (!skillCallName(response.answer)) break;
            continue;
          }
          break;
        }
        const helped = await createAgentRunResponse({
          agentKey: pluginRuntimeKey(match.runtimeAgentKey),
          prompt: studioPluginHelpPrompt(prompt, match.name),
          brandId,
          brandName,
          moduleScope,
          priorTurns,
          model: textModel,
          vipSkillKey: match.key,
          studio: true,
          purpose: "helper",
        });
        const help = isSkillCallReply(helped.answer) ? "" : helped.answer.trim();
        if (!help) break;
        if (/copy/i.test(`${match.name} ${match.key}`)) {
          response = {
            ...response,
            answer: withCopywriterConfirmation(help, prompt),
          };
          break;
        }
        const continued = await createAgentRunResponse({
          agentKey: normalizedAgentKey,
          prompt: studioPluginContinuePrompt(prompt, match.name, help),
          brandId,
          brandName,
          moduleScope,
          priorTurns,
          model: textModel,
          vipSkillKey: studioSkillKey,
          studio: true,
        });
        if (!continued.answer.trim()) break;
        response = continued;
      }
      if (isSkillCallReply(response.answer)) {
        const continued = await createAgentRunResponse({
          agentKey: normalizedAgentKey,
          prompt: studioOwnedWorkPrompt(
            prompt,
            skillCallName(response.answer) ?? "that skill",
          ),
          brandId,
          brandName,
          moduleScope,
          priorTurns,
          model: textModel,
          vipSkillKey: studioSkillKey,
        });
        const delivered = continued.answer
          .split("\n")
          .filter((line) => !/^\s*SKILL:/i.test(line))
          .join("\n")
          .trim();
        if (delivered) {
          response = { ...continued, answer: delivered };
        }
      }
    } else if (
      prematurePublicationBuild(
        vipSkillKey,
        prompt,
        skillCallName(response.answer) ?? "",
      )
    ) {
      const continued = await createAgentRunResponse({
        agentKey: normalizedAgentKey,
        prompt: [
          prompt,
          "Naming a poster only chooses the format. Ask the next required publication question.",
          "Do not hand off to the poster designer or the image generator, and do not write the finished publication yet.",
          "Do not write SKILL:, PROMPT:, or VIDEO:.",
        ].join("\n\n"),
        brandId,
        brandName,
        moduleScope,
        priorTurns,
        model: textModel,
        vipSkillKey,
      });
      if (continued.answer.trim() && !isSkillCallReply(continued.answer)) {
        response = continued;
      }
    } else if (publicationPrompt && isSkillCallReply(response.answer)) {
      const delivered = response.answer
        .split("\n")
        .filter((line) => !/^\s*SKILL:/i.test(line))
        .join("\n")
        .trim();
      if (delivered) response = { ...response, answer: delivered };
    } else {
      const helped = await answerFromRelatedPlugin({
        answer: response.answer,
        brandId,
        brandName,
        prompt,
        moduleScope,
        priorTurns,
        textModel,
        vipSkillKey,
      });
      if (helped?.answer.trim() && !isSkillCallReply(helped.answer)) {
        const continued = await createAgentRunResponse({
          agentKey: normalizedAgentKey,
          prompt: studioPluginContinuePrompt(
            prompt,
            skillCallName(response.answer) ?? "that skill",
            helped.answer,
          ),
          brandId,
          brandName,
          moduleScope,
          priorTurns,
          model: textModel,
          vipSkillKey,
        });
        if (continued.answer.trim() && !isSkillCallReply(continued.answer)) {
          response = continued;
        }
      } else if (isSkillCallReply(response.answer)) {
        response = {
          ...response,
          answer: visibleSkillReply(response.answer, prompt),
        };
      }
    }
  } else if (
    calledSkill !== normalizedAgentKey &&
    prematurePublicationBuild(vipSkillKey, prompt, calledSkill)
  ) {
    const continued = await createAgentRunResponse({
      agentKey: normalizedAgentKey,
      prompt: [
        prompt,
        "Naming a poster only chooses the format. Ask the next required publication question.",
        "Do not hand off to the poster designer or the image generator, and do not write the finished publication yet.",
        "Do not write SKILL:, PROMPT:, or VIDEO:.",
      ].join("\n\n"),
      brandId,
      brandName,
      moduleScope,
      priorTurns,
      model: textModel,
      vipSkillKey,
    });
    if (continued.answer.trim()) response = continued;
  } else if (calledSkill !== normalizedAgentKey) {
    if (calledSkill === "IMAGE_GENERATOR") {
      return runImageGeneratorAgent({
        profile,
        brandId,
        brandName,
        agent,
        agentKey: calledSkill,
        prompt,
        moduleScope,
        textModel,
        imageModel,
        aspectRatioOverride,
        priorTurns,
        skillPhase,
        resolvedPrompt,
        excludeRunIds,
        chatSince: contextSince,
      });
    }
    if (calledSkill === "VIDEO_GENERATOR") {
      return runVideoGeneratorAgent({
        profile,
        brandId,
        brandName,
        agent,
        agentKey: calledSkill,
        prompt,
        moduleScope,
        textModel,
        videoModel,
        videoQuality,
        videoDurationSeconds,
        videoAspectRatio,
        priorTurns,
        skillPhase,
        resolvedPrompt,
        vipSkillKey: studioSkillKey ?? vipSkillKey,
      });
    }
    response = await createAgentRunResponse({
      agentKey: calledSkill,
      prompt,
      brandId,
      brandName,
      moduleScope,
      priorTurns,
      model: textModel,
    });
    if (!response.answer) {
      runError("The agent did not return an answer.");
    }
  }
  if (
    isImageGenerationRefusal(response.answer) &&
    !prematurePublicationBuild(vipSkillKey, prompt, "image-generator")
  ) {
    const recovered = recoverRefusedGeneration(
      prompt,
      priorTurns,
      response.answer,
    );
    if (recovered?.prompt) {
      const recoveredMessages = generationUserMessages(prompt, priorTurns);
      const recoveredScenario = visualScenarioHold({
        kind: "image",
        skillKey: studioSkillKey ?? vipSkillKey ?? "IMAGE_GENERATOR",
        currentPrompt: prompt,
        priorTurns,
        reply: response.answer,
        productionText: recovered.prompt,
      });
      if (recoveredScenario) {
        return completeClarifyingQuestionRun({
          profile,
          brandId,
          agent,
          agentKey: normalizedAgentKey,
          vipSkillKey: studioSkillKey,
          prompt,
          question: recoveredScenario,
          moduleScope,
          textModel,
          retrievedSources: response.retrievedSources,
          latencyMs: Math.max(0, Date.now() - startedAt),
          usageId: "",
        });
      }
      const recoveredHold =
        skillPhase === "generate"
          ? null
          : generationHoldQuestion(recoveredMessages, "image");
      if (recoveredHold) {
        return completeClarifyingQuestionRun({
          profile,
          brandId,
          agent,
          agentKey: normalizedAgentKey,
          vipSkillKey: studioSkillKey,
          prompt,
          question: recoveredHold,
          moduleScope,
          textModel,
          retrievedSources: response.retrievedSources,
          latencyMs: Math.max(0, Date.now() - startedAt),
          usageId: "",
        });
      }
      return runImageGeneratorAgent({
        profile,
        brandId,
        brandName,
        agent,
        agentKey: "IMAGE_GENERATOR",
        prompt,
        moduleScope,
        textModel,
        imageModel,
        aspectRatioOverride,
        priorTurns,
        skillPhase: "generate",
        resolvedPrompt: readyGenerationPrompt(recovered.prompt, recoveredMessages),
        vipSkillKey: studioSkillKey,
        excludeRunIds,
        chatSince: contextSince,
      });
    }
  }
  response = {
    ...response,
    answer: withCopyNextStep(
      scopeRosterAnswer(response.answer, prompt),
      prompt,
      copyNextStepKind(normalizedAgentKey, studioSkillKey, vipSkillKey),
      priorTurns.map((turn) => turn.prompt).join("\n"),
    ),
  };
  const answerBeforeButtons = withoutCopyNextStep(response.answer);
  response = {
    ...response,
    answer: await withExistingChoiceButtons(response.answer, {
      brandId,
      brandName,
      vipSkillKey: studioSkillKey,
      userText: userSelectionText(priorTurns, prompt),
    }),
  };
  const visualKey = `${studioSkillKey ?? ""} ${vipSkillKey ?? ""} ${normalizedAgentKey}`;
  if (isProductionBrief(response.answer)) {
    const visualKind =
      /video/i.test(visualKey) && !/publication/i.test(visualKey) ? "video" : "image";
    const scenarioHold = visualScenarioHold({
      kind: visualKind,
      skillKey: studioSkillKey ?? vipSkillKey ?? normalizedAgentKey,
      currentPrompt: prompt,
      priorTurns,
      reply: response.answer,
      productionText: response.answer,
    });
    if (scenarioHold) {
      const proposed =
        visualKind === "image"
          ? await draftedImageApproval({
              fallback: scenarioHold,
              brandId,
              prompt,
              priorTurns,
              textModel,
            })
          : { question: scenarioHold, usageId: "" };
      return completeClarifyingQuestionRun({
        profile,
        brandId,
        agent,
        agentKey: normalizedAgentKey,
        vipSkillKey: studioSkillKey,
        prompt,
        question: proposed.question,
        moduleScope,
        textModel,
        retrievedSources: response.retrievedSources,
        latencyMs: Math.max(0, Date.now() - startedAt),
        usageId: proposed.usageId,
      });
    }
    const publicationFile =
      /publication/i.test(visualKey) &&
      publicationExportChoice(prompt, priorTurns) === "file";
    if (!publicationFile) {
      const scene = response.answer.trim();
      response = {
        ...response,
        answer:
          visualKind === "video"
            ? `SKILL_READ: complete\nVIDEO: ${scene}`
            : `SKILL_READ: complete\nPROMPT: ${scene}`,
      };
    }
  }
  const film = markedVideoPrompt(response.answer);
  const heldVideoScenario = videoDirectorGenerationHold(
    studioSkillKey ?? vipSkillKey,
    prompt,
    priorTurns,
    answerBeforeButtons,
  );
  if (film && !heldVideoScenario) {
    const filmMessages = generationUserMessages(prompt, priorTurns);
    const filmException = videoExceptionFor(
      brandName,
      studioSkillKey ?? vipSkillKey,
    );
    const filmHold =
      skillPhase === "generate"
        ? null
        : filmException
          ? filmException.holdQuestion(filmMessages)
          : generationHoldQuestion(filmMessages, "video");
    if (filmHold) {
      return completeClarifyingQuestionRun({
        profile,
        brandId,
        agent,
        agentKey: normalizedAgentKey,
        vipSkillKey: studioSkillKey,
        prompt,
        question: filmHold,
        moduleScope,
        textModel,
        retrievedSources: response.retrievedSources,
        latencyMs: Math.max(0, Date.now() - startedAt),
        usageId: "",
      });
    }
    const confirmedScene = confirmedVideoScene(prompt, priorTurns);
    return runVideoGeneratorAgent({
      profile,
      brandId,
      brandName,
      agent,
      agentKey: "VIDEO_GENERATOR",
      prompt,
      moduleScope,
      textModel,
      videoModel,
      videoQuality,
      videoDurationSeconds,
      videoAspectRatio,
      priorTurns,
      skillPhase: "generate",
      resolvedPrompt: readyGenerationPrompt(
        confirmedScene || film,
        filmMessages,
      ),
      vipSkillKey: studioSkillKey,
    });
  }
  if (heldVideoScenario) {
    response = { ...response, answer: heldVideoScenario };
  }
  const picture = markedImagePrompt(response.answer);
  const pictureScenario =
    picture && !heldVideoScenario
      ? visualScenarioHold({
          kind: "image",
          skillKey: studioSkillKey ?? vipSkillKey ?? "IMAGE_GENERATOR",
          currentPrompt: prompt,
          priorTurns,
          reply: answerBeforeButtons,
          productionText: picture,
        })
      : null;
  if (pictureScenario) {
    const proposed = await draftedImageApproval({
      fallback: pictureScenario,
      brandId,
      prompt,
      priorTurns,
      textModel,
    });
    return completeClarifyingQuestionRun({
      profile,
      brandId,
      agent,
      agentKey: normalizedAgentKey,
      vipSkillKey: studioSkillKey,
      prompt,
      question: proposed.question,
      moduleScope,
      textModel,
      retrievedSources: response.retrievedSources,
      latencyMs: Math.max(0, Date.now() - startedAt),
      usageId: proposed.usageId,
    });
  }
  if (picture && !heldVideoScenario) {
    const pictureMessages = generationUserMessages(prompt, priorTurns);
    const pictureHold =
      skillPhase === "generate"
        ? null
        : generationHoldQuestion(pictureMessages, "image");
    if (pictureHold) {
      return completeClarifyingQuestionRun({
        profile,
        brandId,
        agent,
        agentKey: normalizedAgentKey,
        vipSkillKey: studioSkillKey,
        prompt,
        question: pictureHold,
        moduleScope,
        textModel,
        retrievedSources: response.retrievedSources,
        latencyMs: Math.max(0, Date.now() - startedAt),
        usageId: "",
      });
    }
    return runImageGeneratorAgent({
      profile,
      brandId,
      brandName,
      agent,
      agentKey: "IMAGE_GENERATOR",
      prompt,
      moduleScope,
      textModel,
      imageModel,
      aspectRatioOverride,
      priorTurns,
      skillPhase: "generate",
      resolvedPrompt: readyGenerationPrompt(picture, pictureMessages),
      vipSkillKey: studioSkillKey,
      excludeRunIds,
      chatSince: contextSince,
    });
  }
  if (
    /publication/i.test(studioSkillKey ?? vipSkillKey ?? "") &&
    publicationSceneReady(response.answer) &&
    userConfirmedDeliverable(prompt) &&
    publicationExportChoice(prompt, priorTurns) !== "file"
  ) {
    const scene = userFacingSkillText(response.answer);
    const sceneMessages = generationUserMessages(prompt, priorTurns);
    const sceneHold =
      skillPhase === "generate"
        ? null
        : generationHoldQuestion(sceneMessages, "image");
    if (sceneHold) {
      return completeClarifyingQuestionRun({
        profile,
        brandId,
        agent,
        agentKey: normalizedAgentKey,
        vipSkillKey: studioSkillKey,
        prompt,
        question: sceneHold,
        moduleScope,
        textModel,
        retrievedSources: response.retrievedSources,
        latencyMs: Math.max(0, Date.now() - startedAt),
        usageId: "",
      });
    }
    await withRunUsageReservation({
      brandId,
      kind: "TEXT",
      operation: async (reservation) =>
        recordRunUsage({
          reservation,
          kind: "TEXT",
          model: response.usage.model,
          promptTokens: response.usage.promptTokens,
          completionTokens: response.usage.completionTokens,
          costCents: response.usage.costCents,
        }),
    });
    await keepCurrentChatTurn({
      profile,
      brandId,
      agent,
      agentKey: normalizedAgentKey,
      vipSkillKey: studioSkillKey,
      prompt,
      answer: keepOpeningOnSheet(scene, priorTurns),
      moduleScope,
      textModel,
      priorTurns,
      retrievedSources: response.retrievedSources,
    });
    return {
      runId: "",
      answer: "",
      sources: response.displaySources,
      model: response.usage.model,
      outcome: "ready",
      generationPrompt: readyGenerationPrompt(imageBuildPrompt(scene), sceneMessages),
      routedSkillKey: studioSkillKey ?? undefined,
    };
  }
  const heldImage = promptForGenerationHold(answerBeforeButtons, priorTurns, prompt);
  if (heldImage) {
    const heldMessages = generationUserMessages(prompt, priorTurns);
    const heldScenario = visualScenarioHold({
      kind: "image",
      skillKey: studioSkillKey ?? vipSkillKey ?? "IMAGE_GENERATOR",
      currentPrompt: prompt,
      priorTurns,
      reply: answerBeforeButtons,
      productionText: heldImage,
    });
    if (heldScenario) {
      return completeClarifyingQuestionRun({
        profile,
        brandId,
        agent,
        agentKey: normalizedAgentKey,
        vipSkillKey: studioSkillKey,
        prompt,
        question: heldScenario,
        moduleScope,
        textModel,
        retrievedSources: response.retrievedSources,
        latencyMs: Math.max(0, Date.now() - startedAt),
        usageId: "",
      });
    }
    const heldHold =
      skillPhase === "generate"
        ? null
        : generationHoldQuestion(heldMessages, "image");
    if (heldHold) {
      return completeClarifyingQuestionRun({
        profile,
        brandId,
        agent,
        agentKey: normalizedAgentKey,
        vipSkillKey: studioSkillKey,
        prompt,
        question: heldHold,
        moduleScope,
        textModel,
        retrievedSources: response.retrievedSources,
        latencyMs: Math.max(0, Date.now() - startedAt),
        usageId: "",
      });
    }
    await withRunUsageReservation({
      brandId,
      kind: "TEXT",
      operation: async (reservation) =>
        recordRunUsage({
          reservation,
          kind: "TEXT",
          model: response.usage.model,
          promptTokens: response.usage.promptTokens,
          completionTokens: response.usage.completionTokens,
          costCents: response.usage.costCents,
        }),
    });
    await keepCurrentChatTurn({
      profile,
      brandId,
      agent,
      agentKey: normalizedAgentKey,
      vipSkillKey: studioSkillKey,
      prompt,
      answer: answerBeforeButtons,
      moduleScope,
      textModel,
      priorTurns,
      retrievedSources: response.retrievedSources,
    });
    return {
      runId: "",
      answer: "",
      sources: response.displaySources,
      model: response.usage.model,
      outcome: "ready",
      generationPrompt: readyGenerationPrompt(heldImage, heldMessages),
      routedSkillKey: studioSkillKey ?? undefined,
    };
  }
  const documentKey = studioSkillKey ?? vipSkillKey ?? "";
  const publicationFile = publicationFileReady(
    documentKey,
    prompt,
    priorTurns,
    answerBeforeButtons,
  );
  const campaignWriting = /campaign/i.test(documentKey);
  const socialWriting = /social/i.test(documentKey);
  const exportNow = campaignWriting
    ? wantsGeneratedDownload(prompt, priorTurns)
    : socialWriting
      ? wantsSocialDownload(prompt, priorTurns)
      : documentExportAllowed(documentKey, prompt) || placeHtmlOnPage;
  const offeredFile = exportNow
    ? downloadDocumentForPage(
        documentKey,
        answerBeforeButtons,
        priorTurns.map((turn) => turn.answer),
      )
    : null;
  const confirmedDocument =
    exportNow && sectionDocumentReady(documentKey, answerBeforeButtons)
      ? stripDownloadOffer(userFacingSkillText(answerBeforeButtons).trim())
      : "";
  const finishedDocument =
    offeredFile ||
    confirmedDocument ||
    (publicationFile
      ? stripDownloadOffer(userFacingSkillText(answerBeforeButtons).trim())
      : "");
  if (finishedDocument) {
    const sheetDocument = /publication|social/i.test(documentKey)
      ? keepOpeningOnSheet(finishedDocument, priorTurns)
      : finishedDocument;
    const fileHtml = asDownloadableHtml(
      sheetDocument,
      /campaign/i.test(documentKey)
        ? undefined
        : publicationFile
          ? "Publication"
          : sectionDocumentTitle(documentKey),
      resolveUserFacingLanguage({
        currentRequest: prompt,
        conversationText: priorTurns.map((turn) => turn.prompt).join("\n"),
      }).languageCode,
    );
    const chatAnswer = chatTextWithDownloadNotice(
      sheetDocument,
      fileDownloadNotice(
        prompt,
        priorTurns.map((turn) => turn.prompt).join("\n"),
      ),
    );
    const latencyMs = Math.max(0, Date.now() - startedAt);
    return withRunUsageReservation({
      brandId,
      kind: "TEXT",
      operation: async (reservation) => {
        const usageId = await recordRunUsage({
          reservation,
          kind: "TEXT",
          model: response.usage.model,
          promptTokens: response.usage.promptTokens,
          completionTokens: response.usage.completionTokens,
          costCents: response.usage.costCents,
        });
        const runId = await insertAgentRun({
          brandId,
          agentId: agent.id,
          userId: profile.id,
          agentKey: normalizedAgentKey,
          vipSkillKey: studioSkillKey,
          prompt,
          answer: chatAnswer,
          responseId: response.responseId,
          model: response.usage.model,
          retrievedSources: response.retrievedSources,
          moduleScope,
          latencyMs,
          outputExtras: { file_html: fileHtml },
          outputLanguage: response.outputLanguage,
        });
        await attachRunUsage({ runId, usageIds: [usageId] });
        await insertAgentRunAudit({
          profile,
          brandId,
          agentId: agent.id,
          agentKey: normalizedAgentKey,
          runId,
          model: response.usage.model,
        });
        await storeGeneratedDocument({ brandId, runId, html: fileHtml });
        return {
          runId,
          answer: chatAnswer,
          sources: response.displaySources,
          model: response.usage.model,
          fileHtml,
          outcome: "complete" as const,
          routedSkillKey: studioSkillKey ?? undefined,
        };
      },
    });
  }
  if (campaignWriting && !wantsGeneratedDownload(prompt, priorTurns)) {
    const offered = withCampaignDownloadQuestion(
      answerBeforeButtons,
      prompt,
      priorTurns.map((turn) => turn.prompt).join("\n"),
    );
    if (offered.trim() && offered.trim() !== answerBeforeButtons.trim()) {
      response = { ...response, answer: offered };
    }
  }
  if (socialWriting && !wantsSocialDownload(prompt, priorTurns)) {
    const offered = withSocialDownloadQuestion(
      answerBeforeButtons,
      requestedLanguage,
    );
    if (offered.trim() && offered.trim() !== answerBeforeButtons.trim()) {
      response = { ...response, answer: offered };
    }
  }
  const latencyMs = Math.max(0, Date.now() - startedAt);
  const imageReply =
    /image/i.test(visualKey) && !/video/i.test(visualKey);
  const languageBeforeScenario = imageReply
    ? artworkCopyBeforeLanguage(
        generationUserMessages(prompt, priorTurns),
        response.answer,
        "image",
      )
    : null;
  const artworkRequest = [prompt, ...priorTurns.map((turn) => turn.prompt)].join("\n");
  const artworkException = skillExceptionFor({
    brandName,
    vipSkillKey: studioSkillKey ?? vipSkillKey,
  });
  const videoReply = skillVideoExceptionFor({
    brandName,
    vipSkillKey: studioSkillKey ?? vipSkillKey,
  })?.rewriteReply;
  const shownAnswer = languageBeforeScenario
    ? languageBeforeScenario
    : artworkException?.emphasizeCopy
      ? artworkException.emphasizeCopy(
          videoReply?.(response.answer) ?? response.answer,
          artworkRequest,
        )
      : videoReply?.(response.answer) ?? response.answer;

  return withRunUsageReservation({
    brandId,
    kind: "TEXT",
    operation: async (reservation) => {
      const usageId = await recordRunUsage({
        reservation,
        kind: "TEXT",
        model: response.usage.model,
        promptTokens: response.usage.promptTokens,
        completionTokens: response.usage.completionTokens,
        costCents: response.usage.costCents,
      });
      const runId = await insertAgentRun({
        brandId,
        agentId: agent.id,
        userId: profile.id,
        agentKey: normalizedAgentKey,
        vipSkillKey: studioSkillKey,
        prompt,
        answer: shownAnswer,
        responseId: response.responseId,
        model: response.usage.model,
        retrievedSources: response.retrievedSources,
        moduleScope,
        latencyMs,
        outputLanguage: response.outputLanguage,
      });
      await attachRunUsage({ runId, usageIds: [usageId] });

      await insertAgentRunAudit({
        profile,
        brandId,
        agentId: agent.id,
        agentKey: normalizedAgentKey,
        runId,
        model: response.usage.model,
      });

      return {
        runId,
        answer: shownAnswer,
        sources: response.displaySources,
        model: response.usage.model,
        outcome: "complete",
        routedSkillKey: studioSkillKey ?? undefined,
      };
    },
  });
}

async function keepCurrentChatTurn({
  profile,
  brandId,
  agent,
  agentKey,
  vipSkillKey,
  prompt,
  answer,
  moduleScope,
  textModel,
  priorTurns,
  retrievedSources = [],
}: {
  profile: UserProfile;
  brandId: string;
  agent: AgentRunContextRow;
  agentKey: CatalogAgentKey;
  vipSkillKey?: string | null;
  prompt: string;
  answer: string;
  moduleScope: AgentKnowledgeModuleScope;
  textModel: TextModelId;
  priorTurns: SkillConversationTurn[];
  retrievedSources?: unknown[];
}) {
  const text = userFacingSkillText(answer).trim();
  if (!text) return;
  const alreadySaved = priorTurns.some(
    (turn) => userFacingSkillText(turn.answer).trim() === text,
  );
  if (alreadySaved) return;
  const outputLanguage = resolveUserFacingLanguage({
    currentRequest: prompt,
    conversationText: priorTurns.map((turn) => turn.prompt).join("\n"),
  });
  const runId = await insertAgentRun({
    brandId,
    agentId: agent.id,
    userId: profile.id,
    agentKey,
    vipSkillKey,
    prompt,
    answer: text,
    responseId: `chat-${Date.now()}`,
    model: textModel,
    retrievedSources,
    moduleScope,
    latencyMs: 0,
    outputLanguage,
  });
  await insertAgentRunAudit({
    profile,
    brandId,
    agentId: agent.id,
    agentKey,
    runId,
    model: textModel,
  });
}

async function completeClarifyingQuestionRun({
  profile,
  brandId,
  agent,
  agentKey,
  prompt,
  question,
  moduleScope,
  textModel,
  retrievedSources,
  latencyMs,
  usageId,
  extraUsageIds = [],
  vipSkillKey,
}: {
  profile: UserProfile;
  brandId: string;
  agent: AgentRunContextRow;
  agentKey: CatalogAgentKey;
  prompt: string;
  question: string;
  moduleScope: AgentKnowledgeModuleScope;
  textModel: TextModelId;
  retrievedSources: unknown[];
  latencyMs: number;
  usageId: string;
  extraUsageIds?: string[];
  vipSkillKey?: string | null;
}): Promise<AgentRunResult> {
  const outputLanguage = resolveUserFacingLanguage({
    currentRequest: question.trim() || prompt,
  });
  question = scopeRosterAnswer(question, prompt);
  const copyException = skillExceptionFor({ vipSkillKey });
  if (copyException?.emphasizeCopy) {
    question = copyException.emphasizeCopy(question, prompt);
  }
  const responseId = `question-${Date.now()}`;
  const runId = await insertAgentRun({
    brandId,
    agentId: agent.id,
    userId: profile.id,
    agentKey,
    vipSkillKey,
    prompt,
    answer: question,
    responseId,
    model: textModel,
    retrievedSources,
    moduleScope,
    latencyMs,
    outputExtras: { skill_status: "awaiting_answer" },
    outputLanguage,
  });
  await attachRunUsage({
    runId,
    usageIds: [usageId, ...extraUsageIds].filter(Boolean),
  });
  await insertAgentRunAudit({
    profile,
    brandId,
    agentId: agent.id,
    agentKey,
    runId,
    model: textModel,
  });

  return {
    runId,
    answer: question,
    sources: [],
    model: textModel,
    outcome: "question",
  };
}

async function openAISkillConversation({
  catalogKey,
  brandId,
  brandName,
  prompt,
  priorTurns,
  vipSkillKey,
  brandContext,
  standalone,
  purpose = "conversation",
  textModel,
}: {
  catalogKey: "IMAGE_GENERATOR" | "VIDEO_GENERATOR";
  brandId: string;
  brandName: string;
  prompt: string;
  priorTurns: SkillConversationTurn[];
  vipSkillKey?: string | null;
  brandContext: string;
  standalone: boolean;
  purpose?: "conversation" | "produce";
  textModel?: TextModelId;
}) {
  const skill = await resolveRuntimeSkillPrompt({
    agentKey: catalogKey,
    brandId,
    brandName,
    vipSkillKey,
  });
  const prefeed = standalone
    ? buildStandaloneSkillPrefeed(
        (await assignedVipPackageFeed(brandId, vipSkillKey)) || "",
      )
    : buildSkillBrainPrefeed({
        agentKey: catalogKey,
        brainContext: brandContext,
        projectAssetRoster: await resolveBrandVisualRoster({
          brandId,
          brandName,
        }),
      });
  const contract = standalone
    ? buildStandaloneSkillRuntimeContract({ agentKey: catalogKey })
    : buildSkillRuntimeContract({ agentKey: catalogKey });
  const relatedSkills =
    purpose === "produce"
      ? "The requested skill has already answered. Do not reply with SKILL:."
      : relatedSkillCallInstruction(await relatedBrandSkills(brandId, vipSkillKey));
  const effectivePrompt =
    purpose === "conversation"
      ? creativeBriefApprovalFollowUp(prompt, priorTurns) ||
        answeredChoiceFollowUp(prompt, priorTurns) ||
        prompt
      : prompt;
  const userProductText = [...priorTurns.map((turn) => turn.prompt), prompt]
    .filter(Boolean)
    .join("\n");
  const rosterProducts = (
    await rosterChoiceLists({ brandId, brandName, vipSkillKey })
  ).products;
  const productFocus = requestedProductInstruction(userProductText, rosterProducts);
  const produced = await runOpenAISkillAgent({
    instructions: [
      getAgentSystemPrompt(catalogKey, skill, standalone ? "vip" : "general", vipSkillKey),
      skillVideoExceptionFor({ brandName, vipSkillKey })?.chatRule ?? "",
      officialNamesRule(brandName),
      productFocus,
      prefeed,
      contract,
      relatedSkills,
      purpose === "produce"
        ? `Use the skill answer already in the user message. Write the scene in the chat language, then SKILL_READ: complete and one English production line. Keep on-image/on-screen text in the skill's artwork language, not the chat language. Do not reply with SKILL:. ${chosenSubjectRule}`
        : "This reply continues the current chat. Remember every earlier answer, character, product, pattern, logo, scene, copy, and tone. Do not ask again for something already answered. If the user already replied to a choice question (audience, format, time, product), accept that reply even when it is not one of the OPTIONS labels and never ask the same choice again. Do not repeat a creative concept, headline, supporting copy, or claim-limits block already shown in this chat. When the user confirms that brief, continue to the next skill step or PROMPT/VIDEO. Ask one question only when the skill still needs an answer. Reply with SKILL: and another skill's exact name only when this skill's own rules name that skill, or the user explicitly asked for it. Do not mention the copywriter unless one of those is true. When the copywriter's text is shown, wait for the user to confirm it before PROMPT: or VIDEO:. When the skill is ready for an image or video, reply with the production marker. Do not generate pixels or a film in this reply.",
    ].join("\n\n"),
    prompt: skillChatAttachmentPrompt(
      effectivePrompt,
      chatAttachmentFileStore.getStore() ?? [],
    ),
    priorTurns,
    runtime: "openai-responses",
    skillDocuments:
      standalone && vipSkillKey ? listVipSkillDocuments(vipSkillKey) : [],
    purpose,
    model: textModel ?? readLlmModel(),
    brandId,
  });
  return {
    ...produced,
    text: limitAnswerToRequestedProducts(
      produced.text,
      userProductText,
      rosterProducts,
    ),
  };
}

async function draftedImageApproval({
  fallback,
  brandId,
  prompt,
  priorTurns,
  textModel,
}: {
  fallback: string;
  brandId: string;
  prompt: string;
  priorTurns: SkillConversationTurn[];
  textModel: TextModelId;
}) {
  const messages = generationUserMessages(prompt, priorTurns);
  const skipCopy = userSkipsArtworkCopy(messages.join("\n"));
  const artwork = readGenerationReadiness(messages).language;
  if (!artwork) {
    const question = artworkLanguageQuestion(messages, "image");
    if (question) return { question, usageId: "" };
  }
  const persian =
    resolveUserFacingLanguage({
      currentRequest: prompt,
      conversationText: priorTurns
        .map((turn) => `${turn.prompt}\n${turn.answer}`)
        .join("\n"),
    }).languageCode === "fa";
  const paintLanguage = artwork === "fa" ? "Persian" : "English";
  try {
    const produced = await runOpenAISkillAgent({
      instructions: skipCopy
        ? [
            "Propose the image before it is generated.",
            "The user does not need a title or a description.",
            "Write exactly one scenario line and nothing else.",
            "Do not write a title, a subtitle, or a description.",
            "Do not put a title or a description inside the scenario.",
            "The scenario is the scene: who is present, where it happens, and what the image shows.",
            "The scenario scene stays in the chat language so the user can read it.",
            "Do not write PROMPT:, VIDEO:, OPTIONS, or a question.",
            skillReferenceFidelity,
            persian ? "سناریو: صحنه تصویر" : "Scenario: the scene",
          ].join(" ")
        : [
            "Propose the image before it is generated.",
            "Write exactly three lines and nothing else.",
            "Propose the headline, the subtitle, and the scenario yourself from the creative request.",
            `Write the headline and the subtitle only in ${paintLanguage}.`,
            "Do not add a translation, a gloss, or the other language in parentheses.",
            "The title is the short headline painted on the image.",
            "The description is the short subtitle painted under that headline, not a description of the picture.",
            "The scenario is the scene: who is present, where it happens, and what the image shows.",
            "The scenario scene stays in the chat language so the user can read it.",
            "Do not copy a request to add a title, a description, or a scenario.",
            "Do not write PROMPT:, VIDEO:, OPTIONS, or a question.",
            skillReferenceFidelity,
            persian
              ? "عنوان: تیتر کوتاه\nتوضیحات: زیرتیتر کوتاه\nسناریو: صحنه تصویر"
              : "Title: a short headline\nDescription: a short subtitle\nScenario: the scene",
          ].join(" "),
      prompt: skillChatAttachmentPrompt(prompt, chatAttachmentFileStore.getStore() ?? []),
      priorTurns,
      runtime: "openai-responses",
      visual: false,
      purpose: "helper",
      model: textModel,
      brandId,
    });
    const parsed = parseProposedImageBrief(produced.text);
    const sceneOnly = produced.text.match(
      /(?:سناریو|scenario)\s*[:：]\s*([\s\S]+)/i,
    )?.[1];
    const question = skipCopy
      ? formatSceneOnlyApproval(
          (sceneOnly ?? parsed?.scenario ?? produced.text).replace(/\*\*/g, "").trim(),
          persian,
        )
      : parsed
        ? formatImageApproval(
            {
              title: artwork
                ? keepChosenArtworkCopy(parsed.title, artwork)
                : parsed.title,
              description: artwork
                ? keepChosenArtworkCopy(parsed.description, artwork)
                : parsed.description,
              scenario: parsed.scenario,
            },
            persian,
            artwork,
          )
        : fallback;
    const usageId = await withRunUsageReservation({
      brandId,
      kind: "TEXT" as const,
      operation: async (reservation) =>
        recordRunUsage({
          reservation,
          kind: "TEXT",
          model: produced.model,
          promptTokens: produced.promptTokens,
          completionTokens: produced.completionTokens,
          costCents: produced.costCents,
        }),
    });
    return { question, usageId };
  } catch (error) {
    logServerError({
      label: "[image] brief proposal failed; showing the prepared brief",
      error,
      metadata: { brandId },
    });
    return { question: fallback, usageId: "" };
  }
}

async function runImageGeneratorAgent({
  profile,
  brandId,
  brandName,
  agent,
  agentKey,
  prompt,
  moduleScope,
  textModel,
  imageModel = configuredImageModel(),
  aspectRatioOverride = null,
  priorTurns,
  skillPhase,
  resolvedPrompt,
  vipSkillKey,
  editImagePath = "",
  editRegions = [],
  overlayHtml = "",
  excludeRunIds = [],
  chatSince = null,
}: {
  profile: UserProfile;
  brandId: string;
  brandName: string;
  agent: AgentRunContextRow;
  agentKey: CatalogAgentKey;
  prompt: string;
  moduleScope: AgentKnowledgeModuleScope;
  textModel: TextModelId;
  imageModel?: ImageModelId;
  aspectRatioOverride?: Exclude<ImageAspectRatioId, "auto"> | null;
  priorTurns: SkillConversationTurn[];
  skillPhase?: "resolve" | "generate";
  resolvedPrompt?: string;
  vipSkillKey?: string | null;
  editImagePath?: string;
  editRegions?: ImageEditRegion[];
  overlayHtml?: string;
  excludeRunIds?: string[];
  chatSince?: string | null;
}): Promise<AgentRunResult> {
  const standalone = Boolean(
    (
      await resolveRuntimeSkillPrompt({
        agentKey,
        brandId,
        brandName,
        vipSkillKey,
      })
    )?.trim(),
  );
  let searchResult: Awaited<ReturnType<typeof loadSkillBrainKnowledge>>;
  if (standalone) {
    searchResult = { context: "", retrievedSources: [], displaySources: [] };
  } else {
    try {
      searchResult = await loadSkillBrainKnowledge({
        brandId,
        prompt,
        moduleIds:
          moduleScope.filteredModuleIds.length > 0
            ? moduleScope.filteredModuleIds
            : undefined,
      });
    } catch (error) {
      if (!isSkippableOpenRouterError(error)) throw error;
      logServerError({
        label: "[image] brain search unreachable; continuing without Brand Brain",
        error,
        metadata: { brandId },
      });
      searchResult = {
        context: "",
        retrievedSources: [],
        displaySources: [],
      };
    }
  }
  const brandContext = searchResult.context;

  const startedAt = Date.now();
  let optimizedPrompt = promptWithChatAttachments(resolvedPrompt?.trim() || prompt);
  let textUsageId: string | null = null;
  const revisionHold = imageFollowUpScenarioHold({
    skillKey: vipSkillKey ?? "IMAGE_GENERATOR",
    currentPrompt: prompt,
    priorTurns,
  });
  if (revisionHold) {
    const proposed = await draftedImageApproval({
      fallback: revisionHold,
      brandId,
      prompt,
      priorTurns,
      textModel,
    });
    return completeClarifyingQuestionRun({
      profile,
      brandId,
      agent,
      agentKey,
      vipSkillKey,
      prompt,
      question: proposed.question,
      moduleScope,
      textModel,
      retrievedSources: searchResult.retrievedSources,
      latencyMs: Math.max(0, Date.now() - startedAt),
      usageId: proposed.usageId,
    });
  }
  if (skillPhase === "generate") {
    const latestAnswer =
      [...priorTurns].reverse().find((turn) => turn.answer.trim())?.answer ?? "";
    const unconfirmed = visualScenarioHold({
      kind: "image",
      skillKey: vipSkillKey ?? "IMAGE_GENERATOR",
      currentPrompt: prompt,
      priorTurns,
      reply: latestAnswer,
      productionText: optimizedPrompt || latestAnswer,
    });
    if (unconfirmed) {
      const proposed = await draftedImageApproval({
        fallback: unconfirmed,
        brandId,
        prompt,
        priorTurns,
        textModel,
      });
      return completeClarifyingQuestionRun({
        profile,
        brandId,
        agent,
        agentKey,
        vipSkillKey,
        prompt,
        question: proposed.question,
        moduleScope,
        textModel,
        retrievedSources: searchResult.retrievedSources,
        latencyMs: Math.max(0, Date.now() - startedAt),
        usageId: proposed.usageId,
      });
    }
  }
  if (skillPhase !== "generate") {
    const approved =
      approvedVisualPrompt(prompt, priorTurns) ??
      creativeChoicePrompt(prompt, priorTurns);
    if (approved) {
      const imageMessages = generationUserMessages(prompt, priorTurns);
      const latestAnswer =
        [...priorTurns].reverse().find((turn) => turn.answer.trim())?.answer ?? "";
      const scenarioHold = visualScenarioHold({
        kind: "image",
        skillKey: vipSkillKey ?? "IMAGE_GENERATOR",
        currentPrompt: prompt,
        priorTurns,
        reply: latestAnswer,
        productionText: approved,
      });
      if (scenarioHold) {
        const proposed = await draftedImageApproval({
          fallback: scenarioHold,
          brandId,
          prompt,
          priorTurns,
          textModel,
        });
        return completeClarifyingQuestionRun({
          profile,
          brandId,
          agent,
          agentKey,
          vipSkillKey,
          prompt,
          question: proposed.question,
          moduleScope,
          textModel,
          retrievedSources: searchResult.retrievedSources,
          latencyMs: Math.max(0, Date.now() - startedAt),
          usageId: proposed.usageId,
        });
      }
      const imageHold = generationHoldQuestion(imageMessages, "image");
      if (imageHold && !readGenerationReadiness(imageMessages).language) {
        return completeClarifyingQuestionRun({
          profile,
          brandId,
          agent,
          agentKey,
          vipSkillKey,
          prompt,
          question: imageHold,
          moduleScope,
          textModel,
          retrievedSources: searchResult.retrievedSources,
          latencyMs: Math.max(0, Date.now() - startedAt),
          usageId: "",
        });
      }
      optimizedPrompt = readyGenerationPrompt(approved, imageMessages);
      if (skillPhase === "resolve") {
        return {
          runId: "",
          answer: "",
          sources: [],
          model: textModel,
          outcome: "ready",
          generationPrompt: optimizedPrompt,
        };
      }
    } else if (promptEditsLatestImage(prompt, priorTurns)) {
      optimizedPrompt = imageEditPrompt(prompt);
    } else {
    const textStage = await withRunUsageReservation({
      brandId,
      kind: "TEXT",
      operation: async (reservation) => {
        const result = await openAISkillConversation({
          catalogKey: "IMAGE_GENERATOR",
          brandId,
          brandName,
          prompt,
          priorTurns,
          vipSkillKey,
          brandContext,
          standalone,
          textModel,
        });
        const usageId = await recordRunUsage({
          reservation,
          kind: "TEXT",
          model: result.model,
          promptTokens: result.promptTokens,
          completionTokens: result.completionTokens,
          costCents: result.costCents,
        });
        return { ...result, usageId };
      },
    });
    textUsageId = textStage.usageId;
    let reply = textStage.text.trim();
    if (!reply) {
      runError("The agent did not return an answer.");
    }
    const handed = await finishRelatedSkillReply({
      reply,
      catalogKey: "IMAGE_GENERATOR",
      brandId,
      brandName,
      prompt,
      moduleScope,
      priorTurns,
      textModel,
      vipSkillKey,
      brandContext,
      standalone,
    });
    reply = handed.reply;
    let generationPrompt =
      handed.generationPrompt ||
      deliveredVisualPrompt(reply) ||
      promptForGenerationHold(reply, priorTurns, prompt) ||
      (isImageGenerationRefusal(reply)
        ? recoverRefusedGeneration(prompt, priorTurns, reply)?.prompt
        : null);
    const forceUsageIds = [...(handed.extraUsageIds ?? [])];
    if (
      !generationPrompt &&
      shouldForceProduceAfterBriefApproval({
        currentPrompt: prompt,
        priorTurns,
        reply,
      })
    ) {
      const forced = await produceApprovedCreativeBrief({
        catalogKey: "IMAGE_GENERATOR",
        brandId,
        brandName,
        prompt,
        priorTurns,
        vipSkillKey,
        brandContext,
        standalone,
        textModel,
      });
      if (forced?.usageId) forceUsageIds.push(forced.usageId);
      if (forced?.generationPrompt) {
        generationPrompt = forced.generationPrompt;
      } else if (forced?.reply) {
        reply = forced.reply;
        generationPrompt =
          promptForGenerationHold(forced.reply, priorTurns, prompt) ||
          deliveredVisualPrompt(forced.reply);
      }
    }
    if (
      !generationPrompt &&
      shouldRetryAfterRepeatedChoice({
        currentPrompt: prompt,
        priorTurns,
        reply,
      })
    ) {
      const followUp = answeredChoiceFollowUp(prompt, priorTurns);
      const hardPrompt = [
        followUp,
        `User answer: ${prompt.trim()}`,
        "CRITICAL: Do not repeat the previous choice question.",
        "That answer is final even if it is not an OPTIONS label.",
        "Ask only the next missing required skill input, or produce now.",
      ]
        .filter(Boolean)
        .join("\n");
      const retried = await withRunUsageReservation({
        brandId,
        kind: "TEXT",
        operation: async (reservation) => {
          const result = await openAISkillConversation({
            catalogKey: "IMAGE_GENERATOR",
            brandId,
            brandName,
            prompt: hardPrompt,
            priorTurns,
            vipSkillKey,
            brandContext,
            standalone,
            textModel,
          });
          const usageId = await recordRunUsage({
            reservation,
            kind: "TEXT",
            model: result.model,
            promptTokens: result.promptTokens,
            completionTokens: result.completionTokens,
            costCents: result.costCents,
          });
          return { ...result, usageId };
        },
      });
      if (retried.text.trim()) {
        reply = retried.text.trim();
        forceUsageIds.push(retried.usageId);
        generationPrompt =
          deliveredVisualPrompt(reply) ||
          promptForGenerationHold(reply, priorTurns, prompt);
      }
    }
    if (
      generationPrompt &&
      isCopyDraft(reply) &&
      !creativeBriefApprovalFollowUp(prompt, priorTurns)
    ) {
      generationPrompt = "";
    }
    if (generationPrompt) {
      const scenarioHold = visualScenarioHold({
        kind: "image",
        skillKey: vipSkillKey ?? "IMAGE_GENERATOR",
        currentPrompt: prompt,
        priorTurns,
        reply,
        productionText: generationPrompt,
      });
      if (scenarioHold) {
        const proposed = await draftedImageApproval({
          fallback: scenarioHold,
          brandId,
          prompt,
          priorTurns,
          textModel,
        });
        generationPrompt = "";
        reply = proposed.question;
        if (proposed.usageId) forceUsageIds.push(proposed.usageId);
      }
    }
    if (isGenerationConfirmQuestion(reply)) {
      const scene = latestShownScenario(priorTurns);
      if (scene) {
        if (!generationPrompt) {
          generationPrompt = readyGenerationPrompt(
            scene,
            generationUserMessages(prompt, priorTurns),
          );
        }
        reply = "";
      }
    }
    if (generationPrompt) {
      const messages = generationUserMessages(prompt, priorTurns);
      const { language } = readGenerationReadiness(messages);
      if (!language) {
        const hold = generationHoldQuestion(messages, "image");
        if (hold) {
          generationPrompt = "";
          reply = hold;
        }
      } else {
        generationPrompt = applyArtworkLanguage(generationPrompt, language);
      }
    }
    if (generationPrompt) {
      await keepCurrentChatTurn({
        profile,
        brandId,
        agent,
        agentKey,
        vipSkillKey,
        prompt,
        answer: reply,
        moduleScope,
        textModel,
        priorTurns,
        retrievedSources: searchResult.retrievedSources,
      });
      return {
        runId: "",
        answer: "",
        sources: [],
        model: textModel,
        outcome: "ready",
        generationPrompt,
      };
    }
    reply = withCopyNextStep(
      reply,
      prompt,
      "image",
      priorTurns.map((turn) => turn.prompt).join("\n"),
    );
    reply = await withExistingChoiceButtons(reply, {
      brandId,
      brandName,
      vipSkillKey,
      userText: userSelectionText(priorTurns, prompt),
    });
    const imageMessages = generationUserMessages(prompt, priorTurns);
    const languageFirst = artworkCopyBeforeLanguage(imageMessages, reply, "image");
    if (languageFirst) reply = languageFirst;
    return completeClarifyingQuestionRun({
      profile,
      brandId,
      agent,
      agentKey,
      vipSkillKey,
      prompt,
      question: reply,
      moduleScope,
      textModel,
      retrievedSources: handed.retrievedSources ?? searchResult.retrievedSources,
      latencyMs: Math.max(0, Date.now() - startedAt),
      usageId: textStage.usageId,
      extraUsageIds: forceUsageIds, 
    });
    }
  }
  if (!editImagePath && promptEditsLatestImage(prompt, priorTurns)) {
    const previousImage = await latestChatImagePath({
      brandId,
      agentId: agent.id,
      userId: profile.id,
      excludeRunIds,
      chatSince,
    });
    if (previousImage && parseOwnedAgentMediaPath(previousImage, brandId)) {
      editImagePath = previousImage;
      if (!/Edit the attached current image/i.test(optimizedPrompt)) {
        optimizedPrompt = imageEditPrompt(optimizedPrompt);
      }
    }
  }
  if (!editImagePath) {
    const roster = await rosterChoiceLists({ brandId, brandName, vipSkillKey });
    optimizedPrompt = promptForLatestCast(
      optimizedPrompt,
      priorTurns,
      prompt,
      roster.characters,
    );
    const missingChoice =
      chatItemSuggestionsEnabled() && allowsVisualRoster(vipSkillKey)
        ? unansweredRosterQuestion(userSelectionText(priorTurns, prompt), roster)
        : "";
    if (missingChoice) {
      return completeClarifyingQuestionRun({
        profile,
        brandId,
        agent,
        agentKey,
        vipSkillKey,
        prompt,
        question: missingChoice,
        moduleScope,
        textModel,
        retrievedSources: searchResult.retrievedSources,
        latencyMs: Math.max(0, Date.now() - startedAt),
        usageId: textUsageId ?? "",
      });
    }
  }
  let brandStills: Array<{
    id: string;
    source: string;
    role?: BrandImageReferenceRole;
  }> = [];
  const userSelection = userSelectionText(priorTurns, prompt);
  const editingPicture = Boolean(editImagePath);
  const editRequest = prompt;
  try {
    const memory = conversationMemoryText(
      priorTurns,
      `${prompt}\n${optimizedPrompt}`,
    );
    // Keep product choice tied to the user's messages only — never the
    // production prompt, or every roster product named there gets attached.
    const stillSelection = editingPicture ? editRequest : userSelection;
    brandStills = standalone
      ? await assignedGenerationStills(
          brandId,
          editingPicture ? editRequest : `${userSelection}\n${optimizedPrompt}`,
          vipSkillKey,
          editingPicture ? editRequest : optimizedPrompt,
          stillSelection,
          editingPicture,
        )
      : (
          await collectBrandVideoReferences({
            brandId,
            prompt: memory,
          })
        ).stills;
  } catch (error) {
    if (
      !isMissingTableError(error) &&
      !isMissingRelationInSchemaCacheError(error)
    ) {
      throw error;
    }
    logServerError({
      label: "[image] brand stills unavailable; continuing without file references",
      error,
      metadata: { brandId },
    });
  }
  let editStill: {
    id: string;
    source: string;
    role?: BrandImageReferenceRole;
  } | null = null;
  if (editImagePath) {
    let bytes = await downloadAgentImage(editImagePath);
    if (editRegions.length > 0) {
      try {
        bytes = Buffer.from(await annotateImageRegions(bytes, editRegions));
      } catch (error) {
        logServerError({
          label: "[image] region marks failed; editing the original picture",
          error,
          metadata: { brandId },
        });
      }
    }
    editStill = {
      id: "current-image",
      source: `data:image/png;base64,${bytes.toString("base64")}`,
      role: "reference",
    };
  }
  const matchedException = skillExceptionFor({ brandName, vipSkillKey });
  const skillException = editImagePath
    ? matchedException
      ? editOnlyException(matchedException)
      : null
    : matchedException;
  const providerImageModel = skillException
    ? skillExceptionGenerateModel(skillException)
    : resolveImageModelForProvider(imageModel);
  const imageReferenceLimit = isOpenRouterImageModel(providerImageModel)
    ? openRouterImageReferenceLimit(providerImageModel)
    : isHiggsfieldImageModel(providerImageModel)
      ? higgsfieldImageReferenceLimit(providerImageModel)
      : 4;
  const subjectText = editingPicture ? prompt : userSelection;
  brandStills = keepRequestedCharacterStills(
    brandStills,
    generationCharacterText(subjectText, optimizedPrompt),
  );
  brandStills = keepRequestedProductStills(
    brandStills,
    editingPicture ? editRequest : `${userSelection}\n${optimizedPrompt}`,
  );
  const attached = chatAttachmentStore.getStore() ?? [];
  brandStills = skillException?.packReferences
    ? skillException.packReferences(
        editStill ? [editStill, ...brandStills] : brandStills,
        editingPicture ? editRequest : `${userSelection}\n${optimizedPrompt}`,
        imageReferenceLimit,
        attached,
      )
    : withChatAttachments(
          orderGenerationReferences({
            brand: brandStills,
            edit: editStill,
            limit: imageReferenceLimit,
          }),
          imageReferenceLimit,
        );

  const imageRoster = await rosterChoiceLists({ brandId, brandName, vipSkillKey });
  const artworkLanguage = readGenerationReadiness(
    generationUserMessages(prompt, priorTurns),
  ).language;
  optimizedPrompt = promptForChosenSubjects(
    optimizedPrompt,
    subjectText,
    brandStills,
    editingPicture ? prompt : userSelectionText(priorTurns, prompt),
    vipSkillKey ? generationFontLine(vipSkillKey, artworkLanguage ?? undefined) : "",
    imageRoster.products,
  );
  const imageStage = await withRunUsageReservation({
    brandId,
    kind: "IMAGE",
    operation: async (reservation) => {
      const taggedPrompt = ensurePromptMentions(
        characterSheetPrompt(optimizedPrompt, brandStills),
        [
          ...extractHiggsfieldMentions(prompt).elements,
          ...brandStills
            .map((still) => still.id)
            .filter((id) => !/^(?:current-image|previous-\d+)$/.test(id)),
        ],
      );
      const selection = userSelectionText(priorTurns, prompt);
      const skipCopy = userSkipsArtworkCopy(
        [selection, optimizedPrompt].join("\n"),
      );
      const artwork = artworkCopyFromText([
        taggedPrompt,
        ...priorTurns.map((turn) => turn.answer),
      ]);
      const lines = skipCopy
        ? []
        : linesForArtworkLanguage(artworkLines(artwork), artworkLanguage);
      const slogan = lines.length
        ? `Slogan to paint inside the panel curve during this generation: ${lines.map((line) => `"${line}"`).join(" / ")}. Match the letter color, weight, style, and size to the supplied reference. Do not enlarge or shrink them away from that image. Do not force bold. ${skillReferenceFidelity}`
        : skipCopy
          ? "The user does not need a title or a description. Do not paint a title or a description, and do not add them to the scenario."
          : "";
      const generationPrompt = withReferenceGenerationNote(
        promptWithoutForbiddenSalesText(
          [taggedPrompt, slogan].filter(Boolean).join("\n\n"),
        ),
        brandStills.map((still) => still.id),
      );
      const formats = imageFormatsForRequest(
        selection,
        generationPrompt,
        requestedImageCount(selection),
        aspectRatioOverride ?? configuredImageAspectRatio(),
      );
      logServerInfo({
        label: "[image] generate",
        metadata: {
          brandId,
          imageModel: providerImageModel,
          stillCount: brandStills.length,
          stillNames: brandStills.map((still) => still.id),
          mentions: extractHiggsfieldMentions(taggedPrompt).elements,
          aspectRatios: formats.map((item) => item.aspectRatio),
          resolution: formats[0]?.resolution,
          quality: formats[0]?.quality,
        },
      });
      const inputReferences = stillsToImageInputReferences(
        brandStills,
        imageReferenceLimit,
      );
      let textWritten = false;
      const result = skillException
        ? await runSkillExceptionSequence({
            exception: skillException,
            brandId,
            scenePrompt: generationPrompt,
            aspectRatio: formats[0]?.aspectRatio,
            resolution: formats[0]?.resolution,
            quality: formats[0]?.quality,
            formats,
            inputReferences,
            artworkLanguage,
          }).then((sequenced) => {
            textWritten = sequenced.textWritten;
            return sequenced;
          })
        : await generateImage({
            brandId,
            model: providerImageModel,
            prompt: generationPrompt,
            aspectRatio: formats[0]?.aspectRatio,
            resolution: formats[0]?.resolution,
            quality: formats[0]?.quality,
            n: formats.length,
            formats,
            inputReferences,
          });
      const usageId = await recordRunUsage({
        reservation,
        kind: "IMAGE",
        model: result.usage.model,
        imageCount: result.usage.imageCount,
        costCents: result.usage.costCents,
      });
      return { ...result, usageId, textWritten };
    },
  });
  const { b64Images } = imageStage;
  const latencyMs = Math.max(0, Date.now() - startedAt);

  if (b64Images.length === 0) {
    runError("Image model did not return any images.");
  }

  const retrievedSources = searchResult.retrievedSources;

  const outputLanguage = resolveUserFacingLanguage({
    currentRequest: prompt,
    conversationText: priorTurns.map((turn) => turn.prompt).join("\n"),
  });
  const answer = editImagePath
    ? outputLanguage.languageCode === "fa"
      ? `${b64Images.length} تصویر ویرایش شد.`
      : `Edited ${b64Images.length} image(s).`
    : outputLanguage.languageCode === "fa"
      ? `${b64Images.length} تصویر با مدل ${providerImageModel} ساخته شد.`
      : `Generated ${b64Images.length} image(s) with ${providerImageModel}.`;
  const responseId = `image-${Date.now()}`;

  const runId = await insertAgentRun({
    brandId,
    agentId: agent.id,
    userId: profile.id,
    agentKey,
    vipSkillKey,
    prompt,
    hidePrompt: skillPhase === "generate" && repeatsOpenedTurn(prompt, priorTurns),
    editImagePath,
    answer,
    responseId,
    model: providerImageModel,
    retrievedSources,
    moduleScope,
    latencyMs,
    outputExtras: { image_prompt: optimizedPrompt, text_model: textModel },
    outputLanguage,
  });

  const imagePaths: string[] = [];
  const storedPngs: Buffer[] = [];
  for (let i = 0; i < b64Images.length; i += 1) {
    const path = `${brandId}/${runId}/${i}.jpg`;
    const jpegBytes = await uploadAgentHistoryImage({
      storagePath: path,
      imageBytes: Buffer.from(b64Images[i], "base64"),
    });
    storedPngs.push(jpegBytes);
    imagePaths.push(path);
  }

  const publicationFiles = /publication/i.test(vipSkillKey ?? "")
    ? await storePublicationPack({
        brandId,
        runId,
        brief: [optimizedPrompt, prompt, ...priorTurns.map((turn) => turn.answer)].join(
          "\n",
        ),
        imagePng: storedPngs[0] ?? Buffer.alloc(0),
      })
    : [];

  const admin = createAdminClient();
  const { error: outputError } = await admin
    .from("agent_runs")
    .update({
      output: {
        answer,
        response_id: responseId,
        image_prompt: optimizedPrompt,
        image_paths: imagePaths,
        text_model: textModel,
        ...(overlayHtml ? { overlay_html: overlayHtml } : {}),
        ...(publicationFiles.length
          ? {
              publication_files: publicationFiles,
              document_model: publicationDocumentModel(),
            }
          : {}),
        output_locale: outputLanguage.locale,
        text_direction: outputLanguage.textDirection,
        locale_source: outputLanguage.source,
      },
    })
    .eq("id", runId);
  if (outputError) {
    throw outputError;
  }

  await attachRunUsage({
    runId,
    usageIds: [textUsageId, imageStage.usageId].filter(
      (usageId): usageId is string => Boolean(usageId),
    ),
  });

  await insertAgentRunAudit({
    profile,
    brandId,
    agentId: agent.id,
    agentKey,
    runId,
    model: providerImageModel,
  });

  return {
    runId,
    answer,
    sources: [],
    model: providerImageModel,
    imagePaths,
    overlayHtml: overlayHtml || undefined,
    publicationFiles: publicationFiles.length ? publicationFiles : undefined,
    outcome: "complete",
    generationPrompt: optimizedPrompt,
  };
}

async function runVideoGeneratorAgent({
  profile,
  brandId,
  brandName,
  agent,
  agentKey,
  prompt,
  moduleScope,
  textModel,
  videoModel,
  videoQuality,
  videoDurationSeconds,
  videoAspectRatio,
  priorTurns,
  skillPhase,
  resolvedPrompt,
  vipSkillKey,
}: {
  profile: UserProfile;
  brandId: string;
  brandName: string;
  agent: AgentRunContextRow;
  agentKey: CatalogAgentKey;
  prompt: string;
  moduleScope: AgentKnowledgeModuleScope;
  textModel: TextModelId;
  videoModel: VideoModelId;
  videoQuality: VideoQualityId;
  videoDurationSeconds: number;
  videoAspectRatio: VideoAspectRatioId;
  priorTurns: SkillConversationTurn[];
  skillPhase?: "resolve" | "generate";
  resolvedPrompt?: string;
  vipSkillKey?: string | null;
}): Promise<AgentRunResult> {
  const startedAt = Date.now();
  const standalone = Boolean(
    (
      await resolveRuntimeSkillPrompt({
        agentKey,
        brandId,
        brandName,
        vipSkillKey,
      })
    )?.trim(),
  );
  logServerInfo({
    label: "[video] stage",
    metadata: {
      stage: standalone ? "skill-package" : "brain-search",
      brandId,
      requestedModel: videoModel,
    },
  });

  let searchResult: Awaited<ReturnType<typeof loadSkillBrainKnowledge>>;
  if (standalone) {
    searchResult = { context: "", retrievedSources: [], displaySources: [] };
  } else {
    try {
      searchResult = await loadSkillBrainKnowledge({
        brandId,
        prompt,
        moduleIds:
          moduleScope.filteredModuleIds.length > 0
            ? moduleScope.filteredModuleIds
            : undefined,
      });
    } catch (error) {
      if (!isSkippableOpenRouterError(error)) throw error;
      logServerError({
        label: "[video] brain search unreachable; continuing without Brand Brain",
        error,
        metadata: { brandId },
      });
      searchResult = {
        context: "",
        retrievedSources: [],
        displaySources: [],
      };
    }
  }
  const brandContext = searchResult.context;

  let optimizedPrompt = promptWithChatAttachments(resolvedPrompt?.trim() || prompt);
  let textUsageId: string | null = null;
  const confirmedScene = confirmedVideoScene(prompt, priorTurns);
  if (skillPhase === "generate" && confirmedScene) {
    optimizedPrompt = promptWithChatAttachments(
      readyGenerationPrompt(
        confirmedScene,
        generationUserMessages(prompt, priorTurns),
      ),
    );
  } else if (skillPhase !== "generate") {
    const approved = confirmedScene || approvedVisualPrompt(prompt, priorTurns);
    if (approved) {
      const videoMessages = generationUserMessages(prompt, priorTurns);
      const latestAnswer =
        [...priorTurns].reverse().find((turn) => turn.answer.trim())?.answer ?? "";
      const scenarioHold = visualScenarioHold({
        kind: "video",
        skillKey: vipSkillKey ?? "VIDEO_GENERATOR",
        currentPrompt: prompt,
        priorTurns,
        reply: latestAnswer,
        productionText: approved,
      });
      if (scenarioHold) {
        return completeClarifyingQuestionRun({
          profile,
          brandId,
          agent,
          agentKey,
          vipSkillKey,
          prompt,
          question: scenarioHold,
          moduleScope,
          textModel,
          retrievedSources: searchResult.retrievedSources,
          latencyMs: Math.max(0, Date.now() - startedAt),
          usageId: "",
        });
      }
      const videoException = videoExceptionFor(brandName, vipSkillKey);
      const videoHold = videoException
        ? videoException.languageQuestion(videoMessages)
        : generationHoldQuestion(videoMessages, "video");
      const languageChosen = videoException
        ? videoException.languageChosen(videoMessages)
        : Boolean(readGenerationReadiness(videoMessages).language);
      if (videoHold && !languageChosen) {
        return completeClarifyingQuestionRun({
          profile,
          brandId,
          agent,
          agentKey,
          vipSkillKey,
          prompt,
          question: videoHold,
          moduleScope,
          textModel,
          retrievedSources: searchResult.retrievedSources,
          latencyMs: Math.max(0, Date.now() - startedAt),
          usageId: "",
        });
      }
      optimizedPrompt = readyGenerationPrompt(approved, videoMessages);
    } else {
    const textStage = await withRunUsageReservation({
      brandId,
      kind: "TEXT",
      operation: async (reservation) => {
        logServerInfo({
          label: "[video] stage",
          metadata: { stage: "rewrite-prompt", textModel, requestedModel: videoModel },
        });
        const result = await openAISkillConversation({
          catalogKey: "VIDEO_GENERATOR",
          brandId,
          brandName,
          prompt,
          priorTurns,
          vipSkillKey,
          brandContext,
          standalone,
          textModel,
        });
        const usageId = await recordRunUsage({
          reservation,
          kind: "TEXT",
          model: result.model,
          promptTokens: result.promptTokens,
          completionTokens: result.completionTokens,
          costCents: result.costCents,
        });
        return { ...result, usageId };
      },
    });
    textUsageId = textStage.usageId;
    let reply = textStage.text.trim();
    if (!reply) {
      runError("The agent did not return an answer.");
    }
    const handed = await finishRelatedSkillReply({
      reply,
      catalogKey: "VIDEO_GENERATOR",
      brandId,
      brandName,
      prompt,
      moduleScope,
      priorTurns,
      textModel,
      vipSkillKey,
      brandContext,
      standalone,
    });
    reply = handed.reply;
    let generationPrompt =
      handed.generationPrompt ||
      deliveredVisualPrompt(reply) ||
      promptForVideoGenerationHold(reply, priorTurns, prompt);
    const forceUsageIds = [...(handed.extraUsageIds ?? [])];
    if (
      !generationPrompt &&
      shouldForceProduceAfterBriefApproval({
        currentPrompt: prompt,
        priorTurns,
        reply,
      })
    ) {
      const forced = await produceApprovedCreativeBrief({
        catalogKey: "VIDEO_GENERATOR",
        brandId,
        brandName,
        prompt,
        priorTurns,
        vipSkillKey,
        brandContext,
        standalone,
        textModel,
      });
      if (forced?.usageId) forceUsageIds.push(forced.usageId);
      if (forced?.generationPrompt) {
        generationPrompt = forced.generationPrompt;
      } else if (forced?.reply) {
        reply = forced.reply;
        generationPrompt =
          deliveredVisualPrompt(forced.reply) ||
          promptForVideoGenerationHold(forced.reply, priorTurns, prompt);
      }
    }
    if (
      !generationPrompt &&
      shouldRetryAfterRepeatedChoice({
        currentPrompt: prompt,
        priorTurns,
        reply,
      })
    ) {
      const followUp = answeredChoiceFollowUp(prompt, priorTurns);
      const hardPrompt = [
        followUp,
        `User answer: ${prompt.trim()}`,
        "CRITICAL: Do not repeat the previous choice question.",
        "That answer is final even if it is not an OPTIONS label.",
        "Ask only the next missing required skill input, or produce now.",
      ]
        .filter(Boolean)
        .join("\n");
      const retried = await withRunUsageReservation({
        brandId,
        kind: "TEXT",
        operation: async (reservation) => {
          const result = await openAISkillConversation({
            catalogKey: "VIDEO_GENERATOR",
            brandId,
            brandName,
            prompt: hardPrompt,
            priorTurns,
            vipSkillKey,
            brandContext,
            standalone,
            textModel,
          });
          const usageId = await recordRunUsage({
            reservation,
            kind: "TEXT",
            model: result.model,
            promptTokens: result.promptTokens,
            completionTokens: result.completionTokens,
            costCents: result.costCents,
          });
          return { ...result, usageId };
        },
      });
      if (retried.text.trim()) {
        reply = retried.text.trim();
        forceUsageIds.push(retried.usageId);
        generationPrompt =
          deliveredVisualPrompt(reply) ||
          promptForVideoGenerationHold(reply, priorTurns, prompt);
      }
    }
    if (!generationPrompt) {
      generationPrompt = promptForVideoGenerationHold(reply, priorTurns, prompt);
    }
    if (
      generationPrompt &&
      isCopyDraft(reply) &&
      !creativeBriefApprovalFollowUp(prompt, priorTurns)
    ) {
      generationPrompt = "";
    }
    const heldVideoScenario = visualScenarioHold({
      kind: "video",
      skillKey: vipSkillKey ?? "VIDEO_GENERATOR",
      currentPrompt: prompt,
      priorTurns,
      reply,
      productionText: generationPrompt || "",
    });
    if (heldVideoScenario) {
      generationPrompt = "";
      reply = heldVideoScenario;
    }
    if (isGenerationConfirmQuestion(reply)) {
      const scene = latestShownScenario(priorTurns);
      if (scene) {
        if (!generationPrompt) {
          generationPrompt = readyGenerationPrompt(
            scene,
            generationUserMessages(prompt, priorTurns),
          );
        }
        reply = "";
      }
    }
    if (generationPrompt) {
      const messages = generationUserMessages(prompt, priorTurns);
      const videoException = videoExceptionFor(brandName, vipSkillKey);
      if (videoException) {
        const hold = videoException.holdQuestion(messages);
        if (hold) {
          generationPrompt = "";
          reply = hold;
        }
      } else {
        const { language } = readGenerationReadiness(messages);
        if (!language) {
          const hold = generationHoldQuestion(messages, "video");
          if (hold) {
            generationPrompt = "";
            reply = hold;
          }
        } else {
          generationPrompt = applyArtworkLanguage(generationPrompt, language);
        }
      }
    }
    if (!generationPrompt) {
      reply = withCopyNextStep(
        reply,
        prompt,
        "video",
        priorTurns.map((turn) => turn.prompt).join("\n"),
      );
      reply = await withExistingChoiceButtons(reply, {
        brandId,
        brandName,
        vipSkillKey,
        userText: userSelectionText(priorTurns, prompt),
      });
      return completeClarifyingQuestionRun({
        profile,
        brandId,
        agent,
        agentKey,
        vipSkillKey,
        prompt,
        question: reply,
        moduleScope,
        textModel,
        retrievedSources: handed.retrievedSources ?? searchResult.retrievedSources,
        latencyMs: Math.max(0, Date.now() - startedAt),
        usageId: textStage.usageId,
        extraUsageIds: forceUsageIds,
      });
    }
    optimizedPrompt = generationPrompt;
    }
  }
  const roster = await rosterChoiceLists({ brandId, brandName, vipSkillKey });
  optimizedPrompt = promptForLatestCast(
    optimizedPrompt,
    priorTurns,
    prompt,
    roster.characters,
  );
  const missingChoice =
    chatItemSuggestionsEnabled() && allowsVisualRoster(vipSkillKey)
      ? unansweredRosterQuestion(userSelectionText(priorTurns, prompt), roster)
      : "";
  if (missingChoice) {
    return completeClarifyingQuestionRun({
      profile,
      brandId,
      agent,
      agentKey,
      vipSkillKey,
      prompt,
      question: missingChoice,
      moduleScope,
      textModel,
      retrievedSources: searchResult.retrievedSources,
      latencyMs: Math.max(0, Date.now() - startedAt),
      usageId: textUsageId ?? "",
    });
  }
  let brandStills: Array<{ id: string; source: string; role?: string }> = [];
  const userSelection = userSelectionText(priorTurns, prompt);
  try {
    const memory = conversationMemoryText(
      priorTurns,
      `${prompt}\n${optimizedPrompt}`,
    );
    brandStills = standalone
      ? await assignedGenerationStills(
          brandId,
          `${userSelection}\n${optimizedPrompt}`,
          vipSkillKey,
          optimizedPrompt,
          userSelection,
        )
      : (
          await collectBrandVideoReferences({
            brandId,
            prompt: memory,
          })
        ).stills;
  } catch (error) {
    if (
      !isMissingTableError(error) &&
      !isMissingRelationInSchemaCacheError(error)
    ) {
      throw error;
    }
    logServerError({
      label: "[video] brand stills unavailable; continuing with prompt media",
      error,
      metadata: { brandId },
    });
  }
  brandStills = keepRequestedCharacterStills(
    brandStills,
    generationCharacterText(userSelection, optimizedPrompt),
  );
  brandStills = withChatAttachments(
    orderVideoReferenceStills(
      keepRequestedProductStills(
        brandStills,
        `${userSelection}\n${optimizedPrompt}`,
      ),
    ),
    10,
  );
  const videoException = videoExceptionFor(brandName, vipSkillKey);
  if (videoException) {
    brandStills = videoException.limitReferences(brandStills, userSelection);
  }
  const videoRoster = await rosterChoiceLists({ brandId, brandName, vipSkillKey });
  optimizedPrompt = promptForChosenSubjects(
    optimizedPrompt,
    userSelection,
    brandStills,
    userSelectionText(priorTurns, prompt),
    vipSkillKey
      ? generationFontLine(
          vipSkillKey,
          readGenerationReadiness(generationUserMessages(prompt, priorTurns)).language ??
            undefined,
        )
      : "",
    videoRoster.products,
  );
  const preparedVideo = videoException?.prepare({
    prompt: optimizedPrompt,
    userText: userSelection,
    messages: generationUserMessages(prompt, priorTurns),
    durationSeconds: videoDurationSeconds,
    quality: videoQuality,
    maxDuration: getVideoMaxDurationSeconds(videoModel),
  });
  if (preparedVideo) optimizedPrompt = preparedVideo.prompt;
  const filmDuration = preparedVideo?.durationSeconds ?? videoDurationSeconds;
  const filmQuality = preparedVideo?.quality ?? videoQuality;
  const taggedPrompt = withReferenceGenerationNote(
    ensurePromptMentions(
      characterSheetPrompt(optimizedPrompt, brandStills),
      [
        ...extractHiggsfieldMentions(prompt).elements,
        ...brandStills.map((still) => still.id),
      ],
    ),
    brandStills.map((still) => still.id),
  );
  const collected = collectHiggsfieldVideoReferences(taggedPrompt, {
    images: brandStills.map((still) => still.source),
    names: brandStills.map((still) => still.id),
  });

  logServerInfo({
    label: "[video] run",
    metadata: {
      brandId,
      requestedModel: videoModel,
      quality: filmQuality,
      durationSeconds: filmDuration,
      textModel,
      promptLength: taggedPrompt.length,
      usedOriginalPrompt: optimizedPrompt === prompt,
      stillCount: collected.stills.length,
      stillNames: collected.names,
      brandName,
      mentions: extractHiggsfieldMentions(taggedPrompt).elements,
    },
  });

  const providerVideoModel = videoModel;
  const videoStage = await withRunUsageReservation({
    brandId,
    kind: "IMAGE",
    operation: async (reservation) => {
      logServerInfo({
        label: "[video] stage",
        metadata: { stage: "generate-video", requestedModel: providerVideoModel },
      });
      const result = await generateVideo({
        brandId,
        model: providerVideoModel,
        prompt: taggedPrompt,
        quality: filmQuality,
        durationSeconds: filmDuration,
        aspectRatio: videoAspectRatio,
        referenceImages: collected.stills.map((still) => still.source),
        referenceAssetNames: collected.names,
      });
      const usageId = await recordRunUsage({
        reservation,
        kind: "IMAGE",
        model: result.usage.model,
        imageCount: 1,
        costCents: result.usage.costCents,
      });
      return { ...result, usageId };
    },
  });
  const latencyMs = Math.max(0, Date.now() - startedAt);
  const retrievedSources = searchResult.retrievedSources;
  const outputLanguage = resolveUserFacingLanguage({
    currentRequest: prompt,
    conversationText: priorTurns.map((turn) => turn.prompt).join("\n"),
  });
  const answer =
    outputLanguage.languageCode === "fa"
      ? `۱ ویدیو با مدل ${providerVideoModel} در کیفیت ${filmQuality} و مدت ${filmDuration} ثانیه ساخته شد.`
      : `Generated 1 video with ${providerVideoModel} at ${filmQuality} for ${filmDuration} seconds.`;
  const responseId = videoStage.jobId || `video-${Date.now()}`;

  const runId = await insertAgentRun({
    brandId,
    agentId: agent.id,
    userId: profile.id,
    agentKey,
    vipSkillKey,
    prompt,
    hidePrompt: skillPhase === "generate" && repeatsOpenedTurn(prompt, priorTurns),
    answer,
    responseId,
    model: providerVideoModel,
    retrievedSources,
    moduleScope,
    latencyMs,
    outputExtras: {
      video_prompt: optimizedPrompt,
      text_model: textModel,
      video_quality: filmQuality,
      video_duration_seconds: filmDuration,
    },
    outputLanguage,
  });

  const videoPath = `${brandId}/${runId}/0.mp4`;
  await uploadAgentVideoMp4({
    storagePath: videoPath,
    videoBytes: videoStage.videoBytes,
  });
  const videoPaths = [videoPath];

  const admin = createAdminClient();
  const { error: outputError } = await admin
    .from("agent_runs")
    .update({
      output: {
        answer,
        response_id: responseId,
        video_prompt: optimizedPrompt,
        video_paths: videoPaths,
        text_model: textModel,
        video_quality: filmQuality,
        video_duration_seconds: filmDuration,
        output_locale: outputLanguage.locale,
        text_direction: outputLanguage.textDirection,
        locale_source: outputLanguage.source,
      },
    })
    .eq("id", runId);
  if (outputError) {
    throw outputError;
  }

  await attachRunUsage({
    runId,
    usageIds: [textUsageId, videoStage.usageId].filter(
      (usageId): usageId is string => Boolean(usageId),
    ),
  });

  await insertAgentRunAudit({
    profile,
    brandId,
    agentId: agent.id,
    agentKey,
    runId,
    model: providerVideoModel,
  });

  return {
    runId,
    answer,
    sources: [],
    model: providerVideoModel,
    videoPaths,
    outcome: "complete",
    generationPrompt: optimizedPrompt,
  };
}

export async function deleteCatalogAgentMedia({
  brandId,
  storagePath,
  userId,
}: {
  brandId: string;
  storagePath: string;
  userId?: string;
}) {
  const parsed = parseOwnedAgentMediaPath(storagePath, brandId);
  if (!parsed) {
    runError("This generated file could not be deleted.");
  }

  const admin = createAdminClient();
  let query = admin
    .from("agent_runs")
    .select("id, output")
    .eq("id", parsed.runId)
    .eq("brand_id", brandId);
  if (userId) query = query.eq("user_id", userId);
  const { data, error } = await query.maybeSingle();

  if (error) throw error;
  if (!data) {
    runError("This generated file could not be deleted.");
  }

  const output =
    data.output && typeof data.output === "object"
      ? (data.output as Record<string, unknown>)
      : {};
  if (!outputOwnsStoragePath(output, storagePath)) {
    runError("This generated file could not be deleted.");
  }

  const imagePaths = extractOutputImagePaths(output);
  const videoPaths = extractOutputVideoPaths(output);
  const publicationFiles = extractOutputPublicationFiles(output).filter(
    (file) => file.path !== storagePath,
  );
  const removesDocument =
    extractOutputFilePath(output) === storagePath ||
    (Boolean(extractOutputFileHtml(output)) &&
      /\/document\.html$/i.test(storagePath));
  const nextOutput: Record<string, unknown> = {
    ...output,
    image_paths: imagePaths.filter((path) => path !== storagePath),
    video_paths: videoPaths.filter((path) => path !== storagePath),
  };
  if (Array.isArray(output.publication_files)) {
    nextOutput.publication_files = publicationFiles;
  }
  if (removesDocument) {
    delete nextOutput.file_html;
    delete nextOutput.file_path;
    delete nextOutput.file_bucket;
  }

  await deleteAgentMedia(storagePath);
  const { error: pinError } = await admin
    .from("agent_generated_media_pins")
    .delete()
    .eq("brand_id", brandId)
    .eq("storage_path", storagePath);
  if (
    pinError &&
    !isMissingTableError(pinError) &&
    !isMissingRelationInSchemaCacheError(pinError)
  ) {
    throw pinError;
  }

  const { error: updateError } = await admin
    .from("agent_runs")
    .update({ output: nextOutput })
    .eq("id", parsed.runId)
    .eq("brand_id", brandId);
  if (updateError) throw updateError;
}
