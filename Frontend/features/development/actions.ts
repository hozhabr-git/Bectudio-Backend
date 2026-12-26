"use server";

import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import { requireUserProfile } from "@/features/auth/queries";
import { isDevelopmentUserBrand } from "@/features/development/access";
import { readAttachmentText } from "@/features/development/read-attachment";
import {
  chatAttachmentNote,
  describeChatAttachments,
} from "@/features/agents/runs/chat-attachment";
import {
  hideGenerationLines,
  mediaPromptInstruction,
  readyToGenerate,
  tryExecutionPrompt,
  wantsWebSearch,
} from "@/features/development/try-skill";
import { searchTheWeb } from "@/features/development/web-search";
import { completePluginMakerText } from "@/features/plugin-maker/providers";
import { getPluginMakerProject } from "@/features/plugin-maker/repository";
import { isRtlText } from "@/features/plugin-maker/schema";
import { DomainError } from "@/lib/errors";
import { generateImage } from "@/lib/openrouter/image";
import {
  DEFAULT_TEXT_MODEL,
  DEFAULT_VIDEO_ASPECT_RATIO,
  DEFAULT_VIDEO_DURATION_SECONDS,
  isImageAspectRatioId,
  isImageModelId,
  isTextModelId,
  isVideoModelId,
  isVideoQualityId,
} from "@/lib/openrouter/models";
import {
  checkRequestRateLimit,
  RATE_LIMITED_MESSAGE,
} from "@/lib/rate-limit";
import { ROUTES } from "@/lib/routes";
import { configuredImageModel } from "@/lib/image/config";
import { configuredVideoModel, readDefaultVideoQuality } from "@/lib/video/config";
import { generateVideo } from "@/lib/video";

type LoadedDevelopmentPackage = {
  title: string;
  kind: string;
  files: Array<{ path: string; content: string }>;
};

export async function loadDevelopmentPackageAction(
  projectId: string,
): Promise<{ error: string } | LoadedDevelopmentPackage> {
  const { profile } = await requireUserProfile(ROUTES.developmentTry);
  const access = await getBrandAccessSummaryForProfile(profile.id);
  if (!isDevelopmentUserBrand(access.brandName) || !access.brandId) {
    return { error: "Try skills are only available for development-user." };
  }
  try {
    const project = await getPluginMakerProject(access.brandId, projectId, profile.id);
    if (!project) return { error: "That package was not found." };
    const files = project.files
      .filter((file) => /\.(md|txt|json)$/i.test(file.path))
      .slice(0, 180)
      .map((file) => {
        const skill = file.path === "SKILL.md" || file.path.endsWith("/SKILL.md");
        return {
          path: file.path,
          content: file.content.slice(0, skill ? 60_000 : 4_000),
        };
      });
    return { title: project.title, kind: project.kind, files };
  } catch (error) {
    const message =
      error instanceof DomainError ? error.message : "That package could not be read.";
    return { error: message };
  }
}

type TryChatMessage = { role: "user" | "assistant"; content: string };

function cleanTryMessages(value: TryChatMessage[]) {
  return value
    .filter(
      (message) =>
        (message.role === "user" || message.role === "assistant") &&
        message.content.trim(),
    )
    .slice(-16)
    .map((message) => ({
      role: message.role,
      content: message.content.trim().slice(0, 8_000),
    }));
}

export async function sendDevelopmentTryAction(input: {
  skillText: string;
  mode: "talk" | "picture" | "video";
  messages: TryChatMessage[];
  textModel: string;
  imageModel: string;
  videoModel: string;
  imageAspectRatio: string;
  videoQuality: string;
  again?: boolean;
  attachments?: Array<{ name: string; mediaType: string; base64: string }>;
}): Promise<
  | { reply: string; images: string[]; video: string | null; context: string }
  | { error: string }
> {
  const { profile } = await requireUserProfile(ROUTES.developmentTry);
  const access = await getBrandAccessSummaryForProfile(profile.id);
  if (!isDevelopmentUserBrand(access.brandName) || !access.brandId) {
    return { error: "Try skills are only available for development-user." };
  }
  const skillText = input.skillText.trim().slice(0, 60_000);
  const messages = cleanTryMessages(input.messages);
  if (!skillText || messages.at(-1)?.role !== "user") {
    return { error: "Choose a skill and write a message first." };
  }
  const mode =
    input.mode === "picture" || input.mode === "video" ? input.mode : "talk";
  const limit = await checkRequestRateLimit({
    bucket: "plugin-maker.generate",
    identifiers: [profile.id, "development-try"],
    limit: 40,
    windowSeconds: 60 * 60,
  });
  if (!limit.allowed) return { error: RATE_LIMITED_MESSAGE };
  const textModel = isTextModelId(input.textModel) ? input.textModel : DEFAULT_TEXT_MODEL;
  const allowedTypes = new Set([
    "image/png",
    "image/jpeg",
    "image/webp",
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/plain",
    "text/markdown",
  ]);
  const attachments = (input.attachments ?? [])
    .flatMap((item) => {
      const base64 = item.base64.trim();
      if (!allowedTypes.has(item.mediaType) || !base64 || base64.length > 8_000_000) {
        return [];
      }
      return [{ name: item.name.slice(0, 120), mediaType: item.mediaType, base64 }];
    })
    .slice(0, 4);
  const imageAttachments = attachments.filter((item) => item.mediaType.startsWith("image/"));
  try {
    const notes: string[] = [];
    const latest = messages.at(-1)?.content ?? "";
    if (wantsWebSearch(latest)) {
      const found = await searchTheWeb(latest, textModel);
      if (found) notes.push(`Web search:\n${found}`);
    }
    for (const file of attachments) {
      const text = await readAttachmentText({ ...file, model: textModel });
      if (text) notes.push(`Text read from ${file.name}:\n${text}`);
    }
    const context = notes.join("\n\n").slice(0, 12_000);
    const informed = context
      ? messages.map((message, index) =>
          index === messages.length - 1
            ? { ...message, content: `${message.content}\n\n${context}`.slice(0, 16_000) }
            : message,
        )
      : messages;
    const reply = hideGenerationLines(
      await completePluginMakerText({
        providerId: "openrouter",
        model: textModel,
        system: tryExecutionPrompt(skillText, mode),
        messages: informed,
      }),
    );
    if (!readyToGenerate(informed, mode, input.again === true)) {
      return {
        reply: reply || "What should this skill make?",
        images: [],
        video: null,
        context,
      };
    }
    const mediaPrompt = (
      await completePluginMakerText({
        providerId: "openrouter",
        model: textModel,
        system: mediaPromptInstruction(mode === "video" ? "video" : "picture"),
        messages: informed,
      })
    )
      .replace(/^\s*(PROMPT|VIDEO)\s*:\s*/i, "")
      .trim()
      .slice(0, 4_000);
    const persian = isRtlText(messages.map((message) => message.content).join("\n"));
    if (mode === "video") {
      const video = await generateVideo({
        brandId: access.brandId,
        model: isVideoModelId(input.videoModel)
          ? input.videoModel
          : configuredVideoModel(),
        prompt: [
          mediaPrompt,
          chatAttachmentNote(latest, describeChatAttachments(latest, imageAttachments)),
        ]
          .filter(Boolean)
          .join("\n\n"),
        quality: isVideoQualityId(input.videoQuality)
          ? input.videoQuality
          : readDefaultVideoQuality(),
        durationSeconds: DEFAULT_VIDEO_DURATION_SECONDS,
        aspectRatio: DEFAULT_VIDEO_ASPECT_RATIO,
        referenceImages: imageAttachments.map(
          (item) => `data:${item.mediaType};base64,${item.base64}`,
        ),
      });
      return {
        reply: persian ? "ویدیو آماده است." : "Here is the video.",
        images: [],
        video: `data:${video.mimeType};base64,${video.videoBytes.toString("base64")}`,
        context,
      };
    }
    const aspectRatio =
      isImageAspectRatioId(input.imageAspectRatio) && input.imageAspectRatio !== "auto"
        ? input.imageAspectRatio
        : undefined;
    const described = describeChatAttachments(latest, imageAttachments);
    const image = await generateImage({
      brandId: access.brandId,
      model: isImageModelId(input.imageModel) ? input.imageModel : configuredImageModel(),
      prompt: [mediaPrompt, chatAttachmentNote(latest, described)].filter(Boolean).join("\n\n"),
      aspectRatio,
      n: 1,
      inputReferences: described.flatMap((item) => {
        const role =
          item.role === "logo"
            ? "logo"
            : item.role === "product"
              ? "product"
              : item.role === "character"
                ? "character"
                : "reference";
        return [
          {
            mimeType: item.mediaType,
            base64: item.base64,
            id: item.id,
            role,
          } as const,
        ];
      }),
    });
    return {
      reply: persian ? "تصویر آماده است." : "Here is the picture.",
      images: image.b64Images.map((item) =>
        item.startsWith("data:") ? item : `data:image/png;base64,${item}`,
      ),
      video: null,
      context,
    };
  } catch (error) {
    const message =
      error instanceof DomainError ? error.message : "The skill could not answer.";
    return { error: message };
  }
}
