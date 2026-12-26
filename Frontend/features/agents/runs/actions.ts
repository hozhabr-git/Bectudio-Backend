"use server";

import { revalidatePath } from "next/cache";

import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import { routeBrandChatDemand } from "@/features/agents/brand-chat/orchestrator";
import { requireUserProfile } from "@/features/auth/queries";
import { catalogAgentKeyFromRoute } from "@/features/agents/catalog/schema";
import { readHistoryUpload } from "@/features/agents/runs/history-upload";
import {
  createAgentImageSignedUrls,
  createAgentImageSignedUrlsLoose,
} from "@/features/agents/runs/image-storage";
import {
  isLLMAgentRunConfigError,
} from "@/features/agents/runs/llm";
import {
  listAgentGeneratedMedia,
  markBrandChatRun,
} from "@/features/agents/runs/queries";
import {
  emptyGeneratedMediaPage,
  parseImageEditRegions,
  promptForRegionEdit,
} from "@/features/agents/runs/region-edit";
import {
  chunkMediaPaths,
  filterOwnedAgentMediaPaths,
  outputOwnsStoragePath,
  parseOwnedAgentMediaPath,
  parseChatSince,
  parseExcludedRunIds,
  parseSentAt,
  validateAgentRunFormData,
} from "@/features/agents/runs/schema";
import {
  deleteCatalogAgentMedia,
  isAgentRunServiceError,
  runCatalogAgent,
} from "@/features/agents/runs/services";
import { parseSkillAgentRuntime } from "@/features/agents/runs/skill-agent-sdk";
import type { AgentRunFormState } from "@/features/agents/runs/types";
import { isBudgetExceededError } from "@/features/openrouter/usage";
import { isDomainErrorWithCode } from "@/lib/errors";
import { logServerError, logServerInfo } from "@/lib/logging/server";
import { ROUTES } from "@/lib/routes";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  isMissingRelationInSchemaCacheError,
  isMissingTableError,
} from "@/lib/supabase/errors";
import {
  isUpstreamConnectionError,
  toOpenRouterUserErrorMessage,
} from "@/lib/openai/errors";
import { isHiggsfieldConfigError, isHiggsfieldRequestError } from "@/lib/video/higgsfield";
import { isHiggsfieldMcpHandshakeError } from "@/lib/video/higgsfield-mcp-strategy";
import {
  coerceImageModel,
  coerceTextModel,
  coerceVideoAspectRatio,
  coerceVideoDurationSeconds,
  coerceVideoModel,
  coerceVideoQuality,
  isImageAspectRatioId,
  isImageModelId,
  isTextModelId,
  isVideoAspectRatioId,
  isVideoModelId,
  isVideoQualityId,
} from "@/lib/openrouter/models";
import { parseChatAttachments } from "@/features/agents/runs/chat-attachment";
import {
  checkRequestRateLimit,
  RATE_LIMITED_MESSAGE,
} from "@/lib/rate-limit";

function errorState(message: string): AgentRunFormState {
  return { status: "error", message };
}

export async function runAgentAction(
  _previousState: AgentRunFormState,
  formData: FormData,
): Promise<AgentRunFormState> {
  const { profile } = await requireUserProfile("/agents");
  const validation = validateAgentRunFormData(formData, catalogAgentKeyFromRoute);

  if (validation.error || !validation.agentKey || !validation.prompt) {
    return errorState(validation.error ?? "Agent run request is invalid.");
  }

  const brandChat = formData.get("brand_chat") === "1";
  const editRegions = parseImageEditRegions(formData.get("edit_regions"));
  const writtenPrompt =
    editRegions.length > 0
      ? promptForRegionEdit(validation.prompt, editRegions)
      : validation.prompt;
  const chatAttachments = parseChatAttachments(formData, writtenPrompt);
  const prompt = writtenPrompt;

  const rateLimit = await checkRequestRateLimit({
    bucket: "agent.run",
    identifiers: [profile.id, brandChat ? "BRAND_CHAT" : validation.agentKey],
    limit: 60,
    windowSeconds: 60 * 60,
  });

  if (!rateLimit.allowed) {
    return errorState(RATE_LIMITED_MESSAGE);
  }

  const rawTextModel = formData.get("text_model");
  const rawImageModel = formData.get("image_model");
  const rawVideoModel = formData.get("video_model");
  const rawVideoQuality = formData.get("video_quality");
  const rawVideoDuration = formData.get("video_duration_seconds");
  const rawVideoAspectRatio = formData.get("video_aspect_ratio");
  const textModelOverride = isTextModelId(rawTextModel)
    ? coerceTextModel(rawTextModel)
    : null;
  const imageModelOverride = isImageModelId(rawImageModel)
    ? coerceImageModel(rawImageModel)
    : null;
  const videoModelOverride = isVideoModelId(rawVideoModel)
    ? coerceVideoModel(rawVideoModel)
    : null;
  const videoQualityOverride = isVideoQualityId(rawVideoQuality)
    ? coerceVideoQuality(rawVideoQuality, videoModelOverride ?? undefined)
    : null;
  const videoDurationOverride =
    rawVideoDuration != null && String(rawVideoDuration).trim() !== ""
      ? coerceVideoDurationSeconds(
          rawVideoDuration,
          videoModelOverride ?? undefined,
        )
      : null;
  const videoAspectRatioOverride = isVideoAspectRatioId(rawVideoAspectRatio)
    ? coerceVideoAspectRatio(rawVideoAspectRatio, videoModelOverride ?? undefined)
    : null;
  const rawAspectRatio = formData.get("image_aspect_ratio");
  const aspectRatioOverride =
    isImageAspectRatioId(rawAspectRatio) && rawAspectRatio !== "auto"
      ? rawAspectRatio
      : null;

  if (validation.agentKey === "VIDEO_GENERATOR") {
    logServerInfo({
      label: "[video] form",
      metadata: {
        rawVideoModel:
          typeof rawVideoModel === "string" ? rawVideoModel : rawVideoModel?.toString(),
        videoModelOverride,
        rawVideoQuality:
          typeof rawVideoQuality === "string"
            ? rawVideoQuality
            : rawVideoQuality?.toString(),
        videoQualityOverride,
        rawVideoDuration:
          typeof rawVideoDuration === "string"
            ? rawVideoDuration
            : rawVideoDuration?.toString(),
        videoDurationOverride,
        rawVideoAspectRatio:
          typeof rawVideoAspectRatio === "string"
            ? rawVideoAspectRatio
            : rawVideoAspectRatio?.toString(),
        videoAspectRatioOverride,
        recognizedVideoModel: isVideoModelId(rawVideoModel),
      },
    });
  }

  const skillPhase =
    formData.get("skill_phase") === "resolve" ||
    formData.get("skill_phase") === "generate"
      ? (formData.get("skill_phase") as "resolve" | "generate")
      : undefined;
  const postedSkillKey =
    typeof formData.get("vip_skill_key") === "string"
      ? formData.get("vip_skill_key")?.toString().trim().slice(0, 80) || null
      : null;

  try {
    let agentKey = validation.agentKey;
    let vipSkillKey = postedSkillKey;
    if (brandChat && skillPhase !== "generate") {
      const access = await getBrandAccessSummaryForProfile(profile.id);
      if (!access.brandId || !access.brandName) {
        return errorState("Active brand access is required.");
      }
      const routed = await routeBrandChatDemand({
        brandId: access.brandId,
        brandName: access.brandName,
        prompt,
        userId: profile.id,
        chatSince: parseChatSince(formData.get("chat_since")),
        excludeRunIds: parseExcludedRunIds(formData.get("exclude_run_ids")),
      });
      agentKey = routed.agentKey;
      vipSkillKey = routed.skillKey;
    }
    if (brandChat && skillPhase === "generate" && !vipSkillKey) {
      return errorState("Choose a plugin skill and try again.");
    }

    const result = await runCatalogAgent({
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
      skillPhase:
        agentKey === "IMAGE_GENERATOR" || agentKey === "VIDEO_GENERATOR"
          ? skillPhase
          : undefined,
      resolvedPrompt:
        typeof formData.get("resolved_prompt") === "string"
          ? formData.get("resolved_prompt")?.toString().trim().slice(0, 8000)
          : undefined,
      chatSince: parseChatSince(formData.get("chat_since")),
      excludeRunIds: parseExcludedRunIds(formData.get("exclude_run_ids")),
      agentRuntime: parseSkillAgentRuntime(formData.get("agent_runtime")),
      vipSkillKey,
      editImagePath:
        typeof formData.get("edit_image_path") === "string"
          ? formData.get("edit_image_path")?.toString().trim().slice(0, 300)
          : null,
      editRegions,
      brandChat,
      sentAt: parseSentAt(formData.get("sent_at")),
      chatAttachments,
    });

    if (brandChat && result.runId) {
      try {
        await markBrandChatRun(result.runId);
      } catch (error) {
        logServerError({
          label: "[brand-chat] mark failed",
          error,
          metadata: { runId: result.runId },
        });
      }
    }

    // Refresh only the open chat. revalidatePath("/agents") marks every
    // skill stale, and the client then prefetches each visible skill
    // (for example the campaign page) as a separate RSC request.
    if (brandChat) revalidatePath("/brand");

    return {
      status: "success",
      message:
        result.outcome === "question"
          ? "Agent asked a follow-up question."
          : result.outcome === "ready"
            ? "Agent is ready to generate."
            : "Agent response generated.",
      answer: result.outcome === "ready" ? undefined : result.answer,
      sources: result.sources,
      runId: result.outcome === "ready" ? undefined : result.runId,
      agentKey,
      routedSkillKey: brandChat
        ? result.routedSkillKey ?? vipSkillKey ?? undefined
        : undefined,
      imagePaths: result.imagePaths,
      videoPaths: result.videoPaths,
      fileHtml: result.fileHtml,
      overlayHtml: result.overlayHtml,
      publicationFiles: result.publicationFiles,
      outcome: result.outcome ?? "complete",
      generationPrompt: result.generationPrompt,
    };
  } catch (error) {
    logServerError({
      label: "[agent-runs] run failed",
      error,
      metadata: {
        agentKey: validation.agentKey,
        profileId: profile.id,
      },
    });

    if (
      isBudgetExceededError(error) ||
      isAgentRunServiceError(error) ||
      isLLMAgentRunConfigError(error) ||
      isDomainErrorWithCode(error, "anthropic_config") ||
      isDomainErrorWithCode(error, "brand_chat") ||
      isHiggsfieldRequestError(error) ||
      isHiggsfieldConfigError(error) ||
      isHiggsfieldMcpHandshakeError(error)
    ) {
      return errorState(error.message);
    }

    if (isUpstreamConnectionError(error)) {
      const provider =
        validation.agentKey === "IMAGE_GENERATOR" ? "image" : "video";
      return errorState(
        provider === "image"
          ? "Could not reach OpenAI or Higgsfield from this machine. Check network or VPN, then try again."
          : "Could not reach Higgsfield from this machine. Check network or VPN, then try again.",
      );
    }

    const openRouterMessage = toOpenRouterUserErrorMessage(error);
    if (openRouterMessage) {
      return errorState(openRouterMessage);
    }

    return errorState("The agent could not complete this request.");
  }
}

export async function resolveAgentImageUrlsAction(
  imagePaths: string[],
): Promise<string[]> {
  if (!Array.isArray(imagePaths) || imagePaths.length === 0) return [];
  const { profile } = await requireUserProfile("/agents");

  // Sign only image paths that belong to the caller's own brand — the path's
  // first segment is the owning brand. Otherwise any authenticated user could
  // mint signed URLs for another brand's private images by passing arbitrary
  // paths (cross-tenant IDOR). See filterOwnedAgentImagePaths.
  const access = await getBrandAccessSummaryForProfile(profile.id);
  const ownedPaths = filterOwnedAgentMediaPaths(imagePaths, access.brandId);

  if (ownedPaths.length === 0) return [];

  try {
    return await createAgentImageSignedUrls(ownedPaths);
  } catch (error) {
    logServerError({
      label: "[agent-runs] resolve image urls failed",
      error,
      metadata: { profileId: profile.id, brandId: access.brandId },
    });
    return [];
  }
}

export async function resolveAgentMediaUrlsAction(
  mediaPaths: string[],
): Promise<string[]> {
  if (!Array.isArray(mediaPaths) || mediaPaths.length === 0) return [];
  const { profile } = await requireUserProfile("/agents");
  const access = await getBrandAccessSummaryForProfile(profile.id);
  const ownedPaths = filterOwnedAgentMediaPaths(
    mediaPaths,
    access.brandId,
    mediaPaths.length || 1,
  );

  if (ownedPaths.length === 0) {
    return mediaPaths.map(() => "");
  }

  try {
    const byPath = new Map<string, string>();
    for (const chunk of chunkMediaPaths(ownedPaths)) {
      const urls = await createAgentImageSignedUrlsLoose(chunk);
      chunk.forEach((path, index) => {
        byPath.set(path, urls[index] ?? "");
      });
    }
    // Keep the response aligned with the request order so callers can zip by index.
    return mediaPaths.map((path) => byPath.get(path) ?? "");
  } catch (error) {
    logServerError({
      label: "[agent-runs] resolve media urls failed",
      error,
      metadata: { profileId: profile.id, brandId: access.brandId },
    });
    return mediaPaths.map(() => "");
  }
}

export async function deleteAgentGeneratedMediaAction(
  storagePath: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (typeof storagePath !== "string" || !storagePath.trim()) {
    return { ok: false, message: "Choose a generated file to delete." };
  }

  const { profile } = await requireUserProfile("/agents");
  const access = await getBrandAccessSummaryForProfile(profile.id);
  const parsed = parseOwnedAgentMediaPath(storagePath, access.brandId);
  if (!parsed) {
    return { ok: false, message: "This generated file could not be deleted." };
  }

  try {
    await deleteCatalogAgentMedia({
      brandId: parsed.brandId,
      storagePath,
      userId: profile.id,
    });
    revalidatePath("/agents");
    return { ok: true };
  } catch (error) {
    if (isAgentRunServiceError(error)) {
      return { ok: false, message: error.message };
    }
    logServerError({
      label: "[agent-runs] delete media failed",
      error,
      metadata: { profileId: profile.id, brandId: access.brandId },
    });
    return { ok: false, message: "This generated file could not be deleted." };
  }
}

export async function listAgentGeneratedMediaPageAction(input: {
  agentId: string;
  page?: number;
}) {
  const agentId = input?.agentId?.trim() ?? "";
  const page = Number(input?.page ?? 1);
  if (!/^[0-9a-f-]{36}$/i.test(agentId)) {
    return emptyGeneratedMediaPage();
  }

  const { profile } = await requireUserProfile("/agents");
  const access = await getBrandAccessSummaryForProfile(profile.id);
  if (!access.brandId) return emptyGeneratedMediaPage();

  try {
    return await listAgentGeneratedMedia({
      brandId: access.brandId,
      agentId,
      userId: profile.id,
      page,
    });
  } catch (error) {
    logServerError({
      label: "[agent-runs] list generated media failed",
      error,
      metadata: { profileId: profile.id, brandId: access.brandId },
    });
    return emptyGeneratedMediaPage();
  }
}

export async function setAgentGeneratedMediaPinAction(
  storagePath: string,
  pinned: boolean,
): Promise<{ ok: true; pinned: boolean } | { ok: false; message: string }> {
  if (typeof storagePath !== "string" || !storagePath.trim()) {
    return { ok: false, message: "Choose a generated file to pin." };
  }

  const { profile } = await requireUserProfile("/agents");
  const access = await getBrandAccessSummaryForProfile(profile.id);
  const parsed = parseOwnedAgentMediaPath(storagePath, access.brandId);
  if (!parsed || !access.brandId) {
    return { ok: false, message: "This generated file could not be pinned." };
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("agent_runs")
    .select("id, agent_id, output")
    .eq("id", parsed.runId)
    .eq("brand_id", access.brandId)
    .eq("user_id", profile.id)
    .maybeSingle();
  if (error || !data?.agent_id) {
    return { ok: false, message: "This generated file could not be pinned." };
  }

  if (!outputOwnsStoragePath(data.output, storagePath)) {
    return { ok: false, message: "This generated file could not be pinned." };
  }

  const write = pinned
    ? admin.from("agent_generated_media_pins").upsert(
        {
          brand_id: access.brandId,
          agent_id: data.agent_id,
          storage_path: storagePath,
          pinned_by: profile.id,
          pinned_at: new Date().toISOString(),
        },
        { onConflict: "brand_id,agent_id,storage_path" },
      )
    : admin
        .from("agent_generated_media_pins")
        .delete()
        .eq("brand_id", access.brandId)
        .eq("agent_id", data.agent_id)
        .eq("storage_path", storagePath);
  const { error: pinError } = await write;
  if (pinError) {
    if (
      isMissingTableError(pinError) ||
      isMissingRelationInSchemaCacheError(pinError)
    ) {
      return { ok: false, message: "Pinning is not available yet." };
    }
    logServerError({
      label: "[agent-runs] pin media failed",
      error: pinError,
      metadata: { profileId: profile.id, brandId: access.brandId },
    });
    return { ok: false, message: "This generated file could not be pinned." };
  }

  revalidatePath("/agents");
  return { ok: true, pinned };
}

export async function uploadGeneratedHistoryImageAction(input: {
  agentId?: string;
  mediaType?: string;
  base64?: string;
}) {
  const image = readHistoryUpload(input ?? {});
  if (!image.ok) return image;
  const { saveUploadedHistoryImage } = await import(
    "@/features/agents/runs/save-history-upload"
  );
  return saveUploadedHistoryImage({
    agentId: input?.agentId,
    mediaType: image.mediaType,
    bytes: image.bytes,
  });
}

export async function saveSkillChatIndexAction({
  brandId,
  memoryKey,
  index,
}: {
  brandId: string;
  memoryKey: string;
  index: unknown;
}): Promise<{ ok: true } | { ok: false; message: string }> {
  const { profile } = await requireUserProfile();
  const access = await getBrandAccessSummaryForProfile(profile.id);
  if (!access.brandId || access.brandId !== brandId) {
    return { ok: false, message: "Active brand access is required." };
  }
  const key = typeof memoryKey === "string" ? memoryKey.trim() : "";
  if (!key || key.length > 200) {
    return { ok: false, message: "Chat sheet key is invalid." };
  }
  const { parseSkillChatIndex } = await import("@/features/agents/runs/skill-chats");
  const { saveSkillChatIndex } = await import("@/features/agents/runs/skill-chat-store");
  const parsed = parseSkillChatIndex(JSON.stringify(index));
  if (!parsed) {
    return { ok: false, message: "Chat sheet payload is invalid." };
  }
  try {
    await saveSkillChatIndex({
      brandId: access.brandId,
      userId: profile.id,
      memoryKey: key,
      index: parsed,
    });
    return { ok: true };
  } catch (error) {
    logServerError({
      label: "[agent-runs] save skill chat index failed",
      error,
      metadata: { profileId: profile.id, brandId: access.brandId, memoryKey: key },
    });
    return { ok: false, message: "Chat sheet could not be saved." };
  }
}
