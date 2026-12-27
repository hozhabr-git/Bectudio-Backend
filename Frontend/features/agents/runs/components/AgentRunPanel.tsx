"use client";

import {
  useActionState,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUpIcon,
  BotIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClipboardIcon,
  DownloadIcon,
  ImageIcon,
  PaperclipIcon,
  RectangleHorizontal,
  PencilIcon,
  PinIcon,
  PlusIcon,
  SparklesIcon,
  TimerIcon,
  Trash2Icon,
  UploadIcon,
  FileTextIcon,
  VideoIcon,
} from "lucide-react";

import { localizeAgentName } from "@/features/agents/catalog/agent-copy";
import { useI18n } from "@/lib/i18n/locale-provider";
import { Button } from "@/components/ui/button";
import { InlineLoader } from "@/components/ui/inline-loader";
import { liveThoughts } from "@/features/agents/runs/live-thoughts";
import {
  claimRunIds,
  createSkillChatIndex,
  deleteSkillChat,
  hiddenRunIdsForActive,
  listSkillChats,
  openSkillChat,
  orderRunsByClicks,
  pinSkillChat,
  skillChatRunsFromHistory,
  startSkillChat,
  syncSkillChats,
  type SkillChatIndex,
  type SocialClick,
} from "@/features/agents/runs/skill-chats";
import { Skeleton } from "@/components/ui/skeleton";
import { MarkdownContent } from "@/components/markdown/MarkdownContent";
import { Textarea } from "@/components/ui/textarea";
import type { AgentCatalogItem } from "@/features/agents/catalog/types";
import {
  deleteAgentGeneratedMediaAction,
  listAgentGeneratedMediaPageAction,
  resolveAgentMediaUrlsAction,
  runAgentAction,
  saveSkillChatIndexAction,
  setAgentGeneratedMediaPinAction,
} from "@/features/agents/runs/actions";
import {
  agentArtifactRail,
  campaignDocumentDisplayHtml,
  downloadCardTitle,
  GENERATED_HISTORY_TITLE,
  sectionDocumentTitle,
} from "@/features/agents/runs/artifact-documents";
import { visibleChatPrompt } from "@/features/agents/runs/chat-attachment";
import { HISTORY_UPLOAD_MAX_BYTES } from "@/features/agents/runs/history-upload";
import { chatItemSuggestionsEnabled } from "@/features/agents/runs/chat-suggestions";
import { emptyChatWelcome } from "@/features/agents/runs/empty-chat-welcome";
import { ImageRegionEditor } from "@/features/agents/runs/components/ImageRegionEditor";
import { SizedImage } from "@/features/agents/runs/components/SizedImage";
import {
  IMAGE_SIZE_OPTIONS,
  preferredImageAspectRatio,
} from "@/features/agents/runs/image-format";
import {
  imageModelChoices,
  selectableImageModel,
} from "@/features/agents/runs/model-choices";
import { GENERATED_MEDIA_PAGE_SIZE } from "@/features/agents/runs/region-edit";
import type { RegionCommentDraft } from "@/features/agents/runs/components/ImageRegionEditor";
import {
  composeImageRegionEditRequest,
  EDIT_MARKED_AREAS_PROMPT,
  type AgentGeneratedMediaPage,
  type ImageEditRegion,
} from "@/features/agents/runs/region-edit";
import {
  agentImageThumbnailPath,
  agentMediaThumbnailPath,
  initialAgentRunFormState,
} from "@/features/agents/runs/schema";
import type { AgentRunHistoryItem } from "@/features/agents/runs/types";
import {
  choiceSelectionMode,
  extractChatSuggestions,
  presentUserQuestion,
  resolveSuggestionReply,
  scenarioApprovalOptions,
  skillReplyForConversation,
  visibleAgentAnswer,
} from "@/features/agents/skill-services/question-resolution";
import {
  DEFAULT_IMAGE_MODEL,
  DEFAULT_TEXT_MODEL,
  DEFAULT_VIDEO_MODEL,
  DEFAULT_VIDEO_ASPECT_RATIO,
  DEFAULT_VIDEO_DURATION_SECONDS,
  TEXT_MODELS,
  VIDEO_MODELS,
  isImageModelId,
  isTextModelId,
  isVideoModelId,
  VIDEO_QUALITIES,
  coerceVideoAspectRatio,
  coerceVideoDurationSeconds,
  coerceVideoQuality,
  getVideoAspectRatioOptions,
  getVideoDurationOptions,
  type ImageModelId,
  type TextModelId,
  type VideoAspectRatioId,
  type VideoModelId,
  type VideoQualityId,
} from "@/lib/openrouter/models";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const SKILL_IMAGE_MODEL: ImageModelId = DEFAULT_IMAGE_MODEL;
const SKILL_VIDEO_MODEL: VideoModelId = DEFAULT_VIDEO_MODEL;

function agentUsesImageOptions(agentKey: string, skillRuntime?: string | null) {
  return /IMAGE_GENERATOR/i.test(`${agentKey} ${skillRuntime ?? ""}`);
}

function agentUsesPublicationOptions(
  agentKey: string,
  skillRuntime?: string | null,
  vipSkillKey?: string | null,
) {
  return /PUBLICATION|publication/i.test(
    `${agentKey} ${skillRuntime ?? ""} ${vipSkillKey ?? ""}`,
  );
}

function agentUsesVideoOptions(
  agentKey: string,
  skillRuntime?: string | null,
  vipSkillKey?: string | null,
) {
  return /VIDEO_GENERATOR|VIDEO_DIRECTOR|video[\s_-]*director/i.test(
    `${agentKey} ${skillRuntime ?? ""} ${vipSkillKey ?? ""}`,
  );
}

type LightboxMediaItem = {
  type: "image" | "video" | "file" | "publication";
  url: string;
  prompt?: string | null;
  html?: string;
  overlayHtml?: string;
  title?: string;
  createdAt?: string | null;
};

const IRAN_TIME_ZONE = "Asia/Tehran";
type GeneratedMediaItem = {
  type: "image" | "video";
  path: string;
  url: string;
  thumbUrl?: string;
  createdAt: string | null;
  pinned: boolean;
  prompt?: string | null;
};

function agentPageModelsKey(pageKey: string) {
  return `agent-page-models:${pageKey}`;
}

type PageModels = {
  text?: string;
  image?: string;
  video?: string;
};

function readPageModels(pageKey: string): PageModels {
  try {
    const raw = readStored(agentPageModelsKey(pageKey));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    const record = parsed as Record<string, unknown>;
    return {
      text: typeof record.text === "string" ? record.text : undefined,
      image: typeof record.image === "string" ? record.image : undefined,
      video: typeof record.video === "string" ? record.video : undefined,
    };
  } catch {
    return {};
  }
}

function writePageModel(pageKey: string, field: keyof PageModels, value: string) {
  writeStored(
    agentPageModelsKey(pageKey),
    JSON.stringify({ ...readPageModels(pageKey), [field]: value }),
  );
}

function readStored(key: string) {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem(key) || sessionStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

function writeStored(key: string, value: string) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, value);
    sessionStorage.setItem(key, value);
  } catch {
    /* ignore quota / private-mode failures */
  }
}

const pendingMediaUrlRequests = new Map<string, Promise<string[]>>();

async function shrinkHistoryUpload(file: File) {
  try {
    const bitmap = await createImageBitmap(file);
    const maxEdge = 2048;
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close();
      return file;
    }
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", 0.86);
    });
    return blob ?? file;
  } catch {
    return file;
  }
}

function loadAgentMediaUrls(paths: string[]) {
  const key = paths.join("\n");
  const pending = pendingMediaUrlRequests.get(key);
  if (pending) return pending;
  const request = resolveAgentMediaUrlsAction(paths).finally(() => {
    pendingMediaUrlRequests.delete(key);
  });
  pendingMediaUrlRequests.set(key, request);
  return request;
}

function mediaPathsAwaitingUrl(
  paths: string[],
  signedMediaByPath: Record<string, string>,
) {
  return paths.some(
    (path) => Boolean(path) && !Object.prototype.hasOwnProperty.call(signedMediaByPath, path),
  );
}

function toSignedMediaItems(
  paths: string[],
  type: "image" | "video",
  signedMediaByPath: Record<string, string>,
  hidden: Set<string>,
  createdAt: string | null,
  pinned = false,
  prompt: string | null = null,
): GeneratedMediaItem[] {
  return paths.flatMap((path) => {
    if (hidden.has(path)) return [];
    const url = signedMediaByPath[path];
    if (!url) return [];
    const thumbPath = agentMediaThumbnailPath(path);
    const thumbUrl =
      thumbPath && signedMediaByPath[thumbPath]
        ? signedMediaByPath[thumbPath]
        : undefined;
    return [{ type, path, url, thumbUrl, createdAt, pinned, prompt }];
  });
}

function readyRegionComments(comments: RegionCommentDraft[]): ImageEditRegion[] {
  return comments.flatMap((comment) => {
    const text = comment.comment.trim();
    if (!comment.confirmed || !text) return [];
    return [
      {
        x: comment.x,
        y: comment.y,
        width: comment.width,
        height: comment.height,
        comment: text,
      },
    ];
  });
}

function isRtlText(text: string): boolean {
  const rtl = (text.match(/[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/g) ?? []).length;
  const ltr = (text.match(/[a-zA-Z]/g) ?? []).length;
  return rtl > 0 && rtl * 3 >= ltr;
}

function formatTime(value: string | null) {
  const date = value ? new Date(value) : new Date();
  return date.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function iranDateParts(value: string | null | undefined) {
  const date = value ? new Date(value) : new Date();
  const safe = Number.isNaN(date.getTime()) ? new Date() : date;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: IRAN_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(safe);
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "00";
  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: read("hour"),
    minute: read("minute"),
  };
}

/** Campaign label in Iran local date + time (Asia/Tehran). */
function formatIranCampaignName(value: string | null | undefined) {
  const { year, month, day, hour, minute } = iranDateParts(value);
  return `${year}/${month}/${day} ${hour}:${minute}`;
}

function campaignDownloadFileName(
  value: string | null | undefined,
  html?: string,
) {
  const { year, month, day, hour, minute } = iranDateParts(value);
  const prefix = html?.includes('data-content-calendar="1"')
    ? "content-calendar"
    : "campaign";
  return `${prefix}-${year}-${month}-${day}-${hour}${minute}.html`;
}

function getPlaceholder(agentName: string, mentionTags: string[] = []) {
  const tagHint =
    mentionTags.length > 0
      ? ` Tag files with ${mentionTags
          .slice(0, 6)
          .map((tag) => `@${tag}`)
          .join(" ")}.`
      : " Tag this brand's files with @FileName.";
  if (agentName === "Director") {
    return `Describe the film.${tagHint} Paste still URLs or data URLs if needed.`;
  }
  if (agentName === "Graphic Designer") {
    return `Describe the image.${tagHint}`;
  }
  return `Message ${agentName}`;
}

function getPendingLabel(phase: "asking" | "generating" | "thinking") {
  if (phase === "generating") return "Generating";
  if (phase === "asking") return "";
  return "The agent is thinking";
}

function ThoughtProcess({ lines }: { lines: readonly string[] }) {
  const script = lines.join("\n");
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState(0);

  useEffect(() => {
    const items = script ? script.split("\n").filter(Boolean) : [];
    if (items.length === 0) return;
    let lineIndex = 0;
    let shown = 0;
    let timer = 0;
    setIndex(0);
    setTyped(0);

    const step = () => {
      const line = items[lineIndex] ?? "";
      if (shown < line.length) {
        shown += 1;
        setTyped(shown);
        timer = window.setTimeout(step, 14);
        return;
      }
      if (items.length === 1) return;
      timer = window.setTimeout(() => {
        lineIndex = (lineIndex + 1) % items.length;
        shown = 0;
        setIndex(lineIndex);
        setTyped(0);
        timer = window.setTimeout(step, 14);
      }, 480);
    };

    timer = window.setTimeout(step, 14);
    return () => window.clearTimeout(timer);
  }, [script]);

  const line = lines[index] ?? "";
  if (!line) return null;

  return (
    <p
      role="status"
      aria-live="polite"
      aria-label={line}
      className="py-1 text-sm leading-relaxed text-muted-foreground"
    >
      {line.slice(0, typed)}
      <span
        aria-hidden
        className="ml-px inline-block h-[0.9em] w-px animate-pulse bg-current align-middle"
      />
    </p>
  );
}


function EmptyChatWelcome({
  agentName,
  agentKey,
  brandName,
  vipSkillKey,
  skillRuntime,
  brandChat,
}: {
  agentName: string;
  agentKey: string;
  brandName: string;
  vipSkillKey?: string | null;
  skillRuntime?: string | null;
  brandChat?: boolean;
}) {
  const welcome = emptyChatWelcome({
    agentName,
    agentKey,
    brandName,
    vipSkillKey,
    skillRuntime,
    brandChat,
  });
  return (
    <div dir="rtl" className="mb-12 text-center">
      <h1 className="text-2xl font-semibold tracking-normal text-foreground">
        {welcome.title}
      </h1>
      <p className="mx-auto mt-3 max-w-lg text-sm leading-7 text-foreground/80">
        {welcome.intro}
      </p>
      {welcome.detail ? (
        <p className="mx-auto mt-2 max-w-lg text-sm leading-7 text-foreground/80">
          {welcome.detail}
        </p>
      ) : null}
    </div>
  );
}

function ComposerSubmitButton({
  disabled,
  pending,
  pendingLabel,
}: {
  disabled: boolean;
  pending: boolean;
  pendingLabel: string;
}) {
  const { t } = useI18n();
  const isDisabled = pending || disabled;
  return (
    <Button
      aria-label={t("studio.send")}
      className="size-[30px] rounded-full bg-[#0A0A2E] p-0 text-[#FAFAFA] shadow-xs hover:bg-[#0A0A2E]/90 disabled:opacity-50"
      disabled={isDisabled}
      type="submit"
    >
      {pending ? (
        <InlineLoader label={pendingLabel} size={16} />
      ) : (
        <ArrowUpIcon className="size-4" strokeWidth={2.4} />
      )}
    </Button>
  );
}

function conversationSavedTime(run: AgentRunHistoryItem) {
  const saved = Date.parse(run.createdAt ?? "");
  return Number.isFinite(saved) ? saved : 0;
}

function conversationSentTime(run: AgentRunHistoryItem) {
  const sent = Date.parse(run.startedAt ?? "");
  return Number.isFinite(sent) ? sent : conversationSavedTime(run);
}

function socialClickStorageKey(pageKey: string) {
  return `agent-social-sends:${pageKey}`;
}

function readSocialClicks(pageKey: string): SocialClick[] {
  if (typeof window === "undefined" || !pageKey) return [];
  try {
    const parsed = JSON.parse(
      window.sessionStorage.getItem(socialClickStorageKey(pageKey)) ?? "[]",
    ) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const prompt = "prompt" in item && typeof item.prompt === "string" ? item.prompt : "";
      const sentAt = "sentAt" in item && typeof item.sentAt === "string" ? item.sentAt : "";
      if (!prompt.trim() || !Number.isFinite(Date.parse(sentAt))) return [];
      return [{ prompt, sentAt }];
    });
  } catch {
    return [];
  }
}

function writeSocialClicks(pageKey: string, clicks: readonly SocialClick[]) {
  if (typeof window === "undefined" || !pageKey) return;
  window.sessionStorage.setItem(
    socialClickStorageKey(pageKey),
    JSON.stringify(clicks.slice(-80)),
  );
}

export function AgentChatPanel({
  agent,
  brandName,
  brandId,
  mentionTags = [],
  runHistory = [],
  mediaHistory,
  generatedMediaPage,
  vipSkillKey,
  imageModelOptions,
  videoModelOptions,
  textModelOptions,
  skillRuntime,
  imageModelsVisible = false,
  defaultTextModel,
  defaultImageModel,
  defaultImageAspectRatio = "16:9",
  defaultVideoModel,
  defaultVideoQuality = "480p",
  defaultVideoDurationSeconds = DEFAULT_VIDEO_DURATION_SECONDS,
  defaultVideoAspectRatio = DEFAULT_VIDEO_ASPECT_RATIO,
  hideVideoDuration = false,
  brandChat = false,
  skillLines = [],
  initialChatIndex = null,
  userId,
}: {
  agent: AgentCatalogItem;
  brandName: string;
  brandId?: string;
  userId?: string;
  brandChat?: boolean;
  mentionTags?: string[];
  defaultTextModel?: TextModelId;
  defaultImageModel?: ImageModelId;
  defaultImageAspectRatio?: string;
  defaultVideoModel?: VideoModelId;
  defaultVideoQuality?: VideoQualityId;
  defaultVideoDurationSeconds?: number;
  defaultVideoAspectRatio?: VideoAspectRatioId;
  hideVideoDuration?: boolean;
  runHistory?: AgentRunHistoryItem[];
  mediaHistory?: AgentRunHistoryItem[];
  generatedMediaPage?: AgentGeneratedMediaPage;
  vipSkillKey?: string;
  skillRuntime?: string;
  imageModelsVisible?: boolean;
  textModelOptions?: Array<{ id: string; label: string }>;
  imageModelOptions?: Array<{ id: string; label: string }>;
  videoModelOptions?: Array<{ id: string; label: string }>;
  skillLines?: readonly string[];
  initialChatIndex?: SkillChatIndex | null;
}) {
  const memoryKey = brandChat ? "BRAND_CHAT" : vipSkillKey || agent.key;
  const pageKey =
    brandId && userId ? `${brandId}:${userId}:${memoryKey}` : memoryKey;
  const chatRuns = skillChatRunsFromHistory(runHistory);
  const seededIndex =
    initialChatIndex ?? createSkillChatIndex(chatRuns);
  const [sessionKey, setSessionKey] = useState(0);
  const [chatIndex, setChatIndex] = useState<SkillChatIndex>(() =>
    syncSkillChats(seededIndex, chatRuns),
  );
  const [historyReady] = useState(true);
  const activeChat = chatIndex.chats.find((chat) => chat.id === chatIndex.activeId);
  const chatSince = activeChat?.since ?? "";
  const hiddenRunIds = hiddenRunIdsForActive(chatIndex, runHistory);

  const persistChatIndex = (next: SkillChatIndex) => {
    setChatIndex(next);
    if (!brandId) return;
    void saveSkillChatIndexAction({
      brandId,
      memoryKey,
      index: next,
    });
  };

  useEffect(() => {
    const next = syncSkillChats(chatIndex, skillChatRunsFromHistory(runHistory));
    if (next === chatIndex) return;
    persistChatIndex(next);
    // Intentionally sync when server history grows; persistChatIndex is stable enough here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runHistory, memoryKey]);

  const [signedMediaByPath, setSignedMediaByPath] = useState<
    Record<string, string>
  >({});
  const [keptGeneratedFiles, setKeptGeneratedFiles] = useState<
    Array<{ id: string; html: string; createdAt: string | null }>
  >([]);

  useEffect(() => {
    setKeptGeneratedFiles((current) => {
      const byId = new Map(current.map((item) => [item.id, item]));
      for (const run of runHistory) {
        if (!run.fileHtml?.trim()) continue;
        byId.set(run.id, {
          id: run.id,
          html: run.fileHtml,
          createdAt: run.createdAt,
        });
      }
      for (const run of mediaHistory ?? []) {
        if (!run.fileHtml?.trim() || byId.has(run.id)) continue;
        byId.set(run.id, {
          id: run.id,
          html: run.fileHtml,
          createdAt: run.createdAt,
        });
      }
      return Array.from(byId.values()).sort((left, right) => {
        const leftTime = left.createdAt ? Date.parse(left.createdAt) : Date.now();
        const rightTime = right.createdAt
          ? Date.parse(right.createdAt)
          : Date.now();
        return rightTime - leftTime;
      });
    });
  }, [mediaHistory, runHistory]);

  return (
    <AgentChatSession
      key={sessionKey}
      agent={agent}
      brandName={brandName}
      mentionTags={mentionTags}
      vipSkillKey={vipSkillKey}
      pageKey={pageKey}
      defaultTextModel={defaultTextModel}
      defaultImageModel={defaultImageModel}
      defaultImageAspectRatio={defaultImageAspectRatio}
      defaultVideoModel={defaultVideoModel}
      defaultVideoQuality={defaultVideoQuality}
      defaultVideoDurationSeconds={defaultVideoDurationSeconds}
      defaultVideoAspectRatio={defaultVideoAspectRatio}
      hideVideoDuration={hideVideoDuration}
      textModelOptions={textModelOptions}
      imageModelOptions={imageModelOptions}
      imageModelsVisible={imageModelsVisible}
      videoModelOptions={videoModelOptions}
      skillRuntime={skillRuntime}
      brandChat={brandChat}
      skillLines={skillLines}
      chatSince={chatSince}
      chats={listSkillChats(chatIndex)}
      activeChatId={chatIndex.activeId}
      hiddenRunIds={hiddenRunIds}
      historyReady={historyReady}
      generatedMediaPage={generatedMediaPage}
      mediaHistory={generatedMediaPage ? [] : (mediaHistory ?? runHistory)}
      keptGeneratedFiles={keptGeneratedFiles}
      onKeepGeneratedFile={(file) => {
        setKeptGeneratedFiles((current) => {
          if (current.some((item) => item.id === file.id)) {
            return current.map((item) =>
              item.id === file.id
                ? {
                    ...item,
                    ...file,
                    createdAt: item.createdAt ?? file.createdAt,
                  }
                : item,
            );
          }
          return [file, ...current];
        });
      }}
      runHistory={runHistory}
      signedMediaByPath={signedMediaByPath}
      onSignedMediaByPathChange={setSignedMediaByPath}
      onOpenChat={(id) => {
        if (chatIndex.activeId === id) return;
        const next = openSkillChat(chatIndex, id, new Date().toISOString());
        if (next === chatIndex) return;
        persistChatIndex(next);
        setSessionKey((value) => value + 1);
      }}
      onPinChat={(id, pinned) => {
        const next = pinSkillChat(chatIndex, id, pinned);
        if (next === chatIndex) return;
        persistChatIndex(next);
      }}
      onDeleteChat={(id) => {
        const next = deleteSkillChat(chatIndex, id, new Date().toISOString());
        persistChatIndex(next);
        setSessionKey((value) => value + 1);
      }}
      onStartNewChat={(runIds) => {
        const now = new Date().toISOString();
        const next = startSkillChat(claimRunIds(chatIndex, runIds), now);
        persistChatIndex(next);
        // Keep signed media URLs and generated files across New Chat.
        setSessionKey((value) => value + 1);
      }}
    />
  );
}

function AgentChatSession({
  agent,
  brandName,
  mentionTags = [],
  vipSkillKey,
  pageKey,
  defaultTextModel,
  defaultImageModel,
  defaultImageAspectRatio: _defaultImageAspectRatio = "16:9",
  defaultVideoModel,
  defaultVideoQuality = "480p",
  defaultVideoDurationSeconds = DEFAULT_VIDEO_DURATION_SECONDS,
  defaultVideoAspectRatio = DEFAULT_VIDEO_ASPECT_RATIO,
  hideVideoDuration = false,
  textModelOptions,
  imageModelOptions,
  imageModelsVisible = false,
  videoModelOptions,
  skillRuntime,
  brandChat = false,
  chatSince,
  chats = [],
  activeChatId = "",
  hiddenRunIds,
  historyReady,
  runHistory = [],
  mediaHistory = [],
  keptGeneratedFiles = [],
  onKeepGeneratedFile,
  generatedMediaPage = undefined,
  signedMediaByPath,
  onSignedMediaByPathChange,
  onStartNewChat,
  onOpenChat,
  onPinChat,
  onDeleteChat,
  skillLines = [],
}: {
  agent: AgentCatalogItem;
  brandName: string;
  mentionTags?: string[];
  defaultTextModel?: TextModelId;
  defaultImageModel?: ImageModelId;
  defaultImageAspectRatio?: string;
  defaultVideoModel?: VideoModelId;
  defaultVideoQuality?: VideoQualityId;
  defaultVideoDurationSeconds?: number;
  defaultVideoAspectRatio?: VideoAspectRatioId;
  hideVideoDuration?: boolean;
  vipSkillKey?: string;
  pageKey: string;
  textModelOptions?: Array<{ id: string; label: string }>;
  imageModelOptions?: Array<{ id: string; label: string }>;
  imageModelsVisible?: boolean;
  videoModelOptions?: Array<{ id: string; label: string }>;
  skillRuntime?: string;
  brandChat?: boolean;
  chatSince: string;
  chats?: ReturnType<typeof listSkillChats>;
  activeChatId?: string;
  hiddenRunIds: string[];
  historyReady: boolean;
  runHistory?: AgentRunHistoryItem[];
  mediaHistory?: AgentRunHistoryItem[];
  keptGeneratedFiles?: Array<{
    id: string;
    html: string;
    createdAt: string | null;
  }>;
  onKeepGeneratedFile?: (file: {
    id: string;
    html: string;
    createdAt: string | null;
  }) => void;
  generatedMediaPage?: AgentGeneratedMediaPage;
  signedMediaByPath: Record<string, string>;
  onSignedMediaByPathChange: (
    updater: (current: Record<string, string>) => Record<string, string>,
  ) => void;
  onStartNewChat: (runIds: string[]) => void;
  onOpenChat: (id: string) => void;
  onPinChat: (id: string, pinned: boolean) => void;
  onDeleteChat: (id: string) => void;
  skillLines?: readonly string[];
}) {
  const { locale, t } = useI18n();
  const agentName = localizeAgentName(agent.key, agent.name, locale);
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const historyUploadRef = useRef<HTMLInputElement>(null);
  const chatFilesRef = useRef<
    Array<{ name: string; mediaType: string; base64: string }>
  >([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [state, formAction, isPending] = useActionState(
    runAgentAction,
    initialAgentRunFormState,
  );
  const [, startTransition] = useTransition();

  const [textModel, setTextModel] = useState<TextModelId>(
    defaultTextModel ?? DEFAULT_TEXT_MODEL,
  );
  const [imageModel, setImageModel] = useState<ImageModelId>(
    defaultImageModel ?? SKILL_IMAGE_MODEL,
  );
  const [imageAspectRatio, setImageAspectRatio] = useState("16:9");
  const [videoModel, setVideoModel] = useState<VideoModelId>(
    defaultVideoModel ?? SKILL_VIDEO_MODEL,
  );
  const [videoQuality, setVideoQuality] = useState<VideoQualityId>(() =>
    coerceVideoQuality(defaultVideoQuality, defaultVideoModel ?? SKILL_VIDEO_MODEL),
  );
  const [videoDurationSeconds, setVideoDurationSeconds] = useState(() =>
    coerceVideoDurationSeconds(
      defaultVideoDurationSeconds,
      defaultVideoModel ?? SKILL_VIDEO_MODEL,
    ),
  );
  const [videoAspectRatio, setVideoAspectRatio] = useState<VideoAspectRatioId>(
    () =>
      coerceVideoAspectRatio(
        defaultVideoAspectRatio,
        defaultVideoModel ?? SKILL_VIDEO_MODEL,
      ),
  );
  useEffect(() => {
    const saved = readPageModels(pageKey);
    if (isTextModelId(saved.text)) setTextModel(saved.text);
    if (isImageModelId(saved.image)) setImageModel(selectableImageModel(saved.image));
    if (isVideoModelId(saved.video)) setVideoModel(saved.video);
  }, [pageKey]);
  const [draft, setDraft] = useState("");
  const [pendingFiles, setPendingFiles] = useState<
    Array<{ name: string; mediaType: string; base64: string; url: string }>
  >([]);
  const [sentAttachmentPreviews, setSentAttachmentPreviews] = useState<
    Record<string, string[]>
  >({});
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [submittedPrompt, setSubmittedPrompt] = useState<string | null>(null);
  const [submittedAt, setSubmittedAt] = useState("");
  const submittedAtRef = useRef("");
  const socialSheet = /social/i.test(`${vipSkillKey ?? ""} ${pageKey}`);
  const [socialClicks, setSocialClicks] = useState<SocialClick[]>([]);
  useEffect(() => {
    if (!socialSheet) return;
    setSocialClicks(readSocialClicks(pageKey));
  }, [pageKey, socialSheet]);
  const [keptTurns, setKeptTurns] = useState<
    Array<{ prompt: string; answer: string; sentAt?: string }>
  >([]);
  const [chatPhase, setChatPhase] = useState<"asking" | "generating" | "thinking">(
    "thinking",
  );
  const [activeGenerationPrompt, setActiveGenerationPrompt] = useState<string | null>(
    null,
  );
  const generationRequestRef = useRef<string | null>(null);
  const refreshedRunRef = useRef<string | null>(null);
  const [lightboxItems, setLightboxItems] = useState<LightboxMediaItem[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [removedMediaPaths, setRemovedMediaPaths] = useState<string[]>([]);
  const [deletingMediaPath, setDeletingMediaPath] = useState<string | null>(
    null,
  );
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [mediaToDelete, setMediaToDelete] = useState<{
    path: string;
    type: "image" | "video" | "file" | "publication";
    paths?: string[];
    id?: string;
  } | null>(null);
  const [removedHistoryIds, setRemovedHistoryIds] = useState<string[]>([]);
  const [pinOverrides, setPinOverrides] = useState<Record<string, boolean>>(
    {},
  );
  const [editImagePath, setEditImagePath] = useState<string | null>(null);
  const [editComposerOpen, setEditComposerOpen] = useState(true);
  const editImagePathRef = useRef<string | null>(null);
  const latestTurnRef = useRef<HTMLDivElement>(null);
  const [regionComments, setRegionComments] = useState<RegionCommentDraft[]>([]);
  const regionCommentsRef = useRef<RegionCommentDraft[]>([]);
  const editNoteRef = useRef("");
  const [mediaPage, setMediaPage] = useState<AgentGeneratedMediaPage | null>(
    generatedMediaPage ?? null,
  );
  const [mediaPagePending, setMediaPagePending] = useState(false);
  const [fileHistoryPage, setFileHistoryPage] = useState(1);
  const [publicationHistoryPage, setPublicationHistoryPage] = useState(1);
  const [pinningMediaPath, setPinningMediaPath] = useState<string | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);
  const [uploadingHistoryImage, setUploadingHistoryImage] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [submittedEditPath, setSubmittedEditPath] = useState<string | null>(null);

  useEffect(() => {
    setMediaPage(generatedMediaPage ?? null);
  }, [generatedMediaPage]);

  const isImageAgent = agentUsesImageOptions(agent.key, skillRuntime);
  const isPublicationAgent = agentUsesPublicationOptions(
    agent.key,
    skillRuntime,
    vipSkillKey,
  );
  const isVideoAgent = agentUsesVideoOptions(
    agent.key,
    skillRuntime,
    vipSkillKey,
  );
  const showTextModels = true;
  // Video director/generator must generate video only — never show image models.
  const showImageModels = isVideoAgent
    ? false
    : brandChat || isImageAgent || isPublicationAgent || imageModelsVisible;
  const showVideoModels = brandChat || isVideoAgent;
  const isVisualAgent =
    brandChat || isImageAgent || isVideoAgent || isPublicationAgent;
  const chatColumnClass = "max-w-[920px]";
  const chatShellClass = "max-w-5xl";
  const textOptions =
    textModelOptions ??
    TEXT_MODELS.map((model) => ({ id: model.id, label: model.name }));
  const imageOptions = (imageModelOptions ?? imageModelChoices()).filter(
    (option) => option.id !== "bytedance/seedream/v5/pro",
  );
  const selectedImageModel = (
    imageOptions.some((option) => option.id === imageModel)
      ? imageModel
      : selectableImageModel(imageModel)
  ) as ImageModelId;
  const videoOptions =
    videoModelOptions ??
    VIDEO_MODELS.map((model) => ({ id: model.id, label: model.name }));
  const videoAspectOptions = getVideoAspectRatioOptions(videoModel).map(
    (option) => ({
      id: option.id,
      label:
        option.id === "16:9"
          ? "افقی 16:9"
          : option.id === "9:16"
            ? "عمودی 9:16"
            : option.name,
    }),
  );

  const hiddenRunIdSet = useMemo(() => new Set(hiddenRunIds), [hiddenRunIds]);
  const inCurrentChat = (createdAt: string | null) => {
    if (!historyReady || !chatSince) return true;
    if (!createdAt) return true;
    const created = Date.parse(createdAt);
    const since = Date.parse(chatSince);
    if (!Number.isFinite(created) || !Number.isFinite(since)) return true;
    return created + 1000 >= since;
  };
  // The current sheet keeps its own messages. New Chat hides earlier sheets.
  const historyMediaPaths = useMemo(() => {
    const paths = new Set<string>();
    for (const run of runHistory) {
      for (const path of run.imagePaths) paths.add(path);
      for (const path of run.videoPaths) paths.add(path);
    }
    return paths;
  }, [runHistory]);

  const visibleRunHistory = runHistory.filter(
    (run) =>
      !(historyReady && hiddenRunIdSet.has(run.id)) &&
      inCurrentChat(run.createdAt),
  );
  // Generated media rail stays as full history across New Chat.
  const railMediaHistory = historyReady ? mediaHistory : [];
  // Order by when the question was sent. createdAt is when the answer was
  // saved, so a slow social reply would otherwise sink to the bottom.
  // Social clicks are kept in this tab because that reply outlasts the next one.
  const orderedRuns = orderRunsByClicks(
    visibleRunHistory,
    socialSheet ? socialClicks : [],
    conversationSentTime,
    conversationSavedTime,
  );
  const conversation = orderedRuns.map((item) => item.run);
  const sentMsByRun = new Map(orderedRuns.map((item) => [item.run, item.sent]));
  const visibleConversation = conversation;
  const sizeTouched = useRef(false);
  const ratioFromDraft = preferredImageAspectRatio(draft);
  useEffect(() => {
    if (!showImageModels || sizeTouched.current) return;
    const next = ratioFromDraft ?? "16:9";
    if (next !== imageAspectRatio) setImageAspectRatio(next);
  }, [imageAspectRatio, ratioFromDraft, showImageModels]);

  useEffect(() => {
    if (
      state.outcome !== "ready" ||
      !state.generationPrompt ||
      !submittedPrompt
    ) {
      generationRequestRef.current = null;
      return;
    }
    const followUpKey =
      state.agentKey === "VIDEO_GENERATOR" || (!brandChat && isVideoAgent)
        ? "VIDEO_GENERATOR"
        : "IMAGE_GENERATOR";
    if (
      followUpKey !== "IMAGE_GENERATOR" &&
      followUpKey !== "VIDEO_GENERATOR"
    ) {
      return;
    }
    if (generationRequestRef.current === state.generationPrompt) return;
    generationRequestRef.current = state.generationPrompt;
    setActiveGenerationPrompt(state.generationPrompt);
    setChatPhase("generating");

    const data = new FormData();
    data.set("agent_key", followUpKey);
    if (brandChat) data.set("brand_chat", "1");
    const skillForFollowUp = brandChat ? state.routedSkillKey : vipSkillKey;
    if (skillForFollowUp) data.set("vip_skill_key", skillForFollowUp);
    const pendingRegions = readyRegionComments(regionCommentsRef.current);
    data.set(
      "prompt",
      pendingRegions.length
        ? editNoteRef.current || EDIT_MARKED_AREAS_PROMPT
        : submittedPrompt,
    );
    data.set("resolved_prompt", state.generationPrompt);
    data.set("skill_phase", "generate");
    if (hiddenRunIds.length > 0) {
      data.set("exclude_run_ids", JSON.stringify(hiddenRunIds));
    }
    if (chatFilesRef.current.length > 0) {
      data.set("chat_attachments", JSON.stringify(chatFilesRef.current));
    }
    if (chatSince) data.set("chat_since", chatSince);
    if (submittedAtRef.current) data.set("sent_at", submittedAtRef.current);
    if (editImagePathRef.current) {
      data.set("edit_image_path", editImagePathRef.current);
    }
    if (pendingRegions.length > 0) {
      data.set("edit_regions", JSON.stringify(pendingRegions));
    }
    const followUpIsVideo = followUpKey === "VIDEO_GENERATOR";
    if (!followUpIsVideo) {
      data.set("image_model", selectedImageModel);
      data.set("image_aspect_ratio", imageAspectRatio);
    }
    if (followUpIsVideo) {
      data.set("video_model", videoModel);
      data.set("video_quality", videoQuality);
      data.set("video_duration_seconds", String(videoDurationSeconds));
      data.set("video_aspect_ratio", videoAspectRatio);
    }
    data.set("text_model", textModel);
    startTransition(() => {
      formAction(data);
    });
  }, [
    agent.key,
    formAction,
    selectedImageModel,
    imageAspectRatio,
    isImageAgent,
    isVideoAgent,
    startTransition,
    chatSince,
    state.agentKey,
    state.generationPrompt,
    state.outcome,
    state.routedSkillKey,
    submittedPrompt,
    brandChat,
    vipSkillKey,
    textModel,
    videoModel,
    videoQuality,
    videoDurationSeconds,
    videoAspectRatio,
    hiddenRunIds,
  ]);

  // Refresh server data after a successful run, reset the composer.
  useEffect(() => {
    if (state.status === "success") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDraft("");
      if (state.generationPrompt?.trim()) {
        setActiveGenerationPrompt(state.generationPrompt.trim());
      }
      if (state.outcome !== "ready" && (state.imagePaths?.length ?? 0) > 0) {
        editImagePathRef.current = null;
        setEditImagePath(null);
        regionCommentsRef.current = [];
        setRegionComments([]);
        editNoteRef.current = "";
        chatFilesRef.current = [];
      }
      if (
        state.outcome !== "ready" &&
        ((state.imagePaths?.length ?? 0) > 0 || (state.videoPaths?.length ?? 0) > 0)
      ) {
        chatFilesRef.current = [];
      }
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
      }
      // Image turns answer in two steps: "ready", then the real generation.
      // Refreshing on the first step reloads the chat, and the second step
      // reloads it again. One refresh per saved run is enough.
      if (state.outcome === "ready") return;
      const refreshKey = state.runId || "success";
      if (refreshedRunRef.current === refreshKey) return;
      refreshedRunRef.current = refreshKey;
      router.refresh();
    }
  }, [
    router,
    state.imagePaths,
    state.outcome,
    state.status,
    state.runId,
    state.generationPrompt,
  ]);

  const mediaPromptByRunId = useMemo(() => {
    const map = new Map<string, string>();
    for (const run of runHistory) {
      if (run.mediaPrompt?.trim()) map.set(run.id, run.mediaPrompt.trim());
    }
    if (state.runId && state.generationPrompt?.trim()) {
      map.set(state.runId, state.generationPrompt.trim());
    }
    return map;
  }, [runHistory, state.runId, state.generationPrompt]);
  const latestMediaPaths = [
    ...(state.imagePaths ?? []),
    ...(state.videoPaths ?? []),
  ];
  const latestAwaitingMedia = mediaPathsAwaitingUrl(
    latestMediaPaths,
    signedMediaByPath,
  );

  // Put the cursor back in the composer once a reply is in the chat and the
  // input can accept the next message.
  useEffect(() => {
    if (isPending || state.outcome === "ready" || latestAwaitingMedia) return;
    if (state.status !== "success" && state.status !== "error") return;
    textareaRef.current?.focus();
  }, [
    isPending,
    latestAwaitingMedia,
    state.message,
    state.outcome,
    state.runId,
    state.status,
  ]);
  const historyHasLatest = Boolean(
    state.runId && conversation.some((run) => run.id === state.runId),
  );
  const lastHistoryPrompt = visibleConversation.at(-1)?.promptExcerpt.trim() ?? "";
  const normalizedSubmittedPrompt = submittedPrompt?.trim() ?? "";
  const submittedRepeatsHistory =
    Boolean(normalizedSubmittedPrompt) &&
    lastHistoryPrompt === normalizedSubmittedPrompt;
  const waitingToGenerate =
    state.outcome === "ready" ||
    (chatPhase === "generating" && isPending) ||
    latestAwaitingMedia;
  const pendingLabel = waitingToGenerate
    ? "Generating"
    : chatPhase === "asking"
      ? "Reading"
      : getPendingLabel("thinking");
  const hasLatestMedia =
    (state.imagePaths?.length ?? 0) > 0 || (state.videoPaths?.length ?? 0) > 0;
  const hasGeneratedImage =
    (state.imagePaths?.length ?? 0) > 0 ||
    conversation.some((run) => run.imagePaths.length > 0);
  const promptEditsLatest =
    !editImagePath &&
    !isVideoAgent &&
    (isImageAgent || brandChat) &&
    hasGeneratedImage;
  const hasSignedLatestMedia = [
    ...(state.imagePaths ?? []),
    ...(state.videoPaths ?? []),
  ].some((path) => Boolean(signedMediaByPath[path]));
  const showPendingTurn =
    Boolean(submittedPrompt) &&
    (isPending ||
      state.outcome === "ready" ||
      (latestAwaitingMedia && !historyHasLatest && !hasSignedLatestMedia));
  const showFailedTurn =
    Boolean(submittedPrompt) && state.status === "error" && !isPending;
  const latestTurnVisible =
    state.status === "success" &&
    !isPending &&
    state.outcome !== "ready" &&
    (Boolean(state.answer) || hasLatestMedia) &&
    (!latestAwaitingMedia || hasSignedLatestMedia) &&
    (!state.runId || !hiddenRunIdSet.has(state.runId)) &&
    !historyHasLatest;
  const keptVisible = keptTurns.filter((turn) => {
    const answer = turn.answer.trim();
    if (!answer) return false;
    if (latestTurnVisible && answer === (state.answer ?? "").trim()) return false;
    return !visibleConversation.some((run) => run.answerExcerpt.trim() === answer);
  });
  const liveTurnPinned = showPendingTurn || showFailedTurn || latestTurnVisible;
  const liveClick = Date.parse(submittedAt);
  const visualSlots = [
    ...visibleConversation.map((run) => ({
      key: run.id,
      time: sentMsByRun.get(run) ?? conversationSentTime(run),
    })),
    ...keptVisible.map((turn, index) => ({
      key: `kept:${index}:${turn.answer}`,
      time: Number.isFinite(Date.parse(turn.sentAt ?? ""))
        ? Date.parse(turn.sentAt ?? "")
        : Number.MAX_SAFE_INTEGER,
    })),
    ...(liveTurnPinned
      ? [
          {
            key: "live",
            time: Number.isFinite(liveClick) ? liveClick : Number.MAX_SAFE_INTEGER,
          },
        ]
      : []),
  ].sort((left, right) => left.time - right.time);
  const visualOrder = new Map(visualSlots.map((slot, index) => [slot.key, index]));

  // Resolve signed media URLs for the generated-media rail and visible turns.
  useEffect(() => {
    const historyPaths = [
      ...(mediaPage?.items.map((item) => item.path) ?? []),
      ...(submittedEditPath ? [submittedEditPath] : []),
      ...runHistory.flatMap((run) => [
        ...(run.editImagePath ? [run.editImagePath] : []),
        ...run.imagePaths,
        ...run.videoPaths,
        ...(run.publicationFiles ?? []).map((file) => file.path),
      ]),
      ...railMediaHistory.flatMap((run) => [
        ...(run.editImagePath ? [run.editImagePath] : []),
        ...run.imagePaths,
        ...run.videoPaths,
        ...(run.publicationFiles ?? []).map((file) => file.path),
      ]),
    ];
    const latestPaths = [
      ...(state.imagePaths ?? []),
      ...(state.videoPaths ?? []),
      ...(state.publicationFiles ?? []).map((file) => file.path),
    ];
    const fullPaths = Array.from(new Set([...historyPaths, ...latestPaths]));
    const thumbPaths = fullPaths.flatMap((path) => {
      const thumb = agentMediaThumbnailPath(path);
      return thumb ? [thumb] : [];
    });
    const allPaths = Array.from(new Set([...fullPaths, ...thumbPaths]));
    // Use `in` so a missing thumbnail (stored as "") is not retried forever.
    const unresolved = allPaths.filter(
      (path) => !Object.prototype.hasOwnProperty.call(signedMediaByPath, path),
    );
    if (unresolved.length === 0) {
      return;
    }

    let cancelled = false;
    loadAgentMediaUrls(unresolved).then((urls) => {
      if (cancelled) return;
      onSignedMediaByPathChange((current) => {
        const next = { ...current };
        unresolved.forEach((path, index) => {
          // Always record the attempt. Empty string = missing thumb/file, do not retry.
          next[path] = urls[index] ?? "";
        });
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [
    mediaPage,
    railMediaHistory,
    runHistory,
    signedMediaByPath,
    state.imagePaths,
    state.publicationFiles,
    state.videoPaths,
    submittedEditPath,
  ]);

  // Keep the newest message inside the chat box after each submit.
  useEffect(() => {
    const latest = latestTurnRef.current;
    if (latest && typeof latest.scrollIntoView === "function") {
      latest.scrollIntoView({ block: "nearest", behavior: "smooth" });
      return;
    }
    const el = scrollRef.current;
    if (!el || typeof el.scrollTo !== "function") return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [
    visibleRunHistory.length,
    state.runId,
    state.imagePaths,
    state.videoPaths,
    isPending,
    submittedPrompt,
  ]);

  function openLightboxForMedia(items: LightboxMediaItem[], index: number) {
    if (items.length === 0) return;
    setLightboxItems(items);
    setLightboxIndex(Math.max(0, Math.min(index, items.length - 1)));
    setLightboxOpen(true);
  }

  const generatedMediaRail = useMemo(() => {
    const hidden = new Set(removedMediaPaths);
    const latestPrompt =
      state.generationPrompt?.trim() || activeGenerationPrompt?.trim() || null;
    const historyItems = mediaPage
      ? mediaPage.items.flatMap((item) => {
          if (hidden.has(item.path) || !signedMediaByPath[item.path]) {
            return [];
          }
          const thumbPath = agentMediaThumbnailPath(item.path);
          return [
            {
              type: item.type,
              path: item.path,
              url: signedMediaByPath[item.path],
              thumbUrl:
                (thumbPath && signedMediaByPath[thumbPath]) ||
                signedMediaByPath[item.path] ||
                undefined,
              createdAt: item.createdAt,
              pinned: item.pinned,
              prompt:
                item.generationPrompt?.trim() ||
                mediaPromptByRunId.get(item.runId) ||
                null,
            },
          ];
        })
      : railMediaHistory.flatMap((run) => {
          const prompt = run.mediaPrompt?.trim() || null;
          return [
            ...toSignedMediaItems(
              run.imagePaths,
              "image",
              signedMediaByPath,
              hidden,
              run.createdAt,
              false,
              prompt,
            ),
            ...toSignedMediaItems(
              run.videoPaths,
              "video",
              signedMediaByPath,
              hidden,
              run.createdAt,
              false,
              prompt,
            ),
          ];
        });

    const listedPaths = new Set(
      mediaPage
        ? mediaPage.items.map((item) => item.path)
        : railMediaHistory.flatMap((run) => [
            ...run.imagePaths,
            ...run.videoPaths,
          ]),
    );
    const latestAlreadyListed = Boolean(
      state.runId &&
        (mediaPage
          ? mediaPage.items.some((item) => item.runId === state.runId)
          : railMediaHistory.some((run) => run.id === state.runId)),
    );
    const showLatest = !mediaPage || mediaPage.page === 1;
    // Live turn media only for the current chat session (New Chat remounts state).
    const currentRunId = state.runId;
    const latestFromCurrentChat =
      !currentRunId || !hiddenRunIdSet.has(currentRunId);
    const latestItems =
      showLatest &&
      state.status === "success" &&
      !latestAlreadyListed &&
      latestFromCurrentChat
        ? [
            ...toSignedMediaItems(
              (state.imagePaths ?? []).filter((path) => !listedPaths.has(path)),
              "image",
              signedMediaByPath,
              hidden,
              null,
              false,
              latestPrompt,
            ),
            ...toSignedMediaItems(
              (state.videoPaths ?? []).filter((path) => !listedPaths.has(path)),
              "video",
              signedMediaByPath,
              hidden,
              null,
              false,
              latestPrompt,
            ),
          ]
        : [];

    const pinned = historyItems.filter((item) => item.pinned);
    const rest = historyItems.filter((item) => !item.pinned);
    const seen = new Set<string>();
    const items = [...pinned, ...latestItems, ...rest].filter((item) => {
      if (seen.has(item.path)) return false;
      seen.add(item.path);
      return true;
    });
    const unresolved = (path: string) =>
      Boolean(path) &&
      !hidden.has(path) &&
      !Object.prototype.hasOwnProperty.call(signedMediaByPath, path);
    const pageItems = mediaPage
      ? mediaPage.items.filter((item) => !hidden.has(item.path))
      : [];
    const latestUnresolved = [
      ...(state.imagePaths ?? []),
      ...(state.videoPaths ?? []),
    ].some(unresolved);
    const historyUnresolved = railMediaHistory
      .flatMap((run) => [...run.imagePaths, ...run.videoPaths])
      .some(unresolved);
    const awaiting = mediaPage
      ? pageItems.some((item) => unresolved(item.path)) || latestUnresolved
      : historyUnresolved || latestUnresolved;
    const placeholderCount = mediaPage
      ? Math.min(mediaPage.pageSize, Math.max(pageItems.length, 1))
      : Math.min(
          6,
          Math.max(
            railMediaHistory.reduce(
              (total, run) =>
                total + run.imagePaths.length + run.videoPaths.length,
              0,
            ) +
              (state.imagePaths?.length ?? 0) +
              (state.videoPaths?.length ?? 0),
            1,
          ),
        );
    return {
      items,
      loading: mediaPagePending || (items.length === 0 && awaiting),
      placeholderCount,
    };
  }, [
    mediaPage,
    mediaPagePending,
    railMediaHistory,
    signedMediaByPath,
    state.status,
    state.runId,
    state.imagePaths,
    state.videoPaths,
    state.generationPrompt,
    activeGenerationPrompt,
    mediaPromptByRunId,
    removedMediaPaths,
    hiddenRunIdSet,
  ]);
  const generatedMediaHistory = generatedMediaRail.items;
  const historyLoading = generatedMediaRail.loading;
  const historyPlaceholderCount = generatedMediaRail.placeholderCount;

  function requestDeleteMedia(
    path: string,
    type: "image" | "video" | "file" | "publication",
    extra?: { paths?: string[]; id?: string },
  ) {
    if (deletingMediaPath) return;
    setDeleteError(null);
    setMediaToDelete({ path, type, paths: extra?.paths, id: extra?.id });
  }

  async function confirmDeleteMedia() {
    if (!mediaToDelete || deletingMediaPath) return;
    const { path, paths, id } = mediaToDelete;
    const targets = paths?.length ? paths : [path];
    setDeletingMediaPath(path);
    for (const target of targets) {
      const result = await deleteAgentGeneratedMediaAction(target);
      if (!result.ok) {
        setDeletingMediaPath(null);
        setDeleteError(result.message);
        return;
      }
    }
    setDeletingMediaPath(null);
    setRemovedMediaPaths((current) =>
      Array.from(new Set([...current, ...targets])),
    );
    if (id) {
      setRemovedHistoryIds((current) =>
        current.includes(id) ? current : [...current, id],
      );
    }
    setMediaToDelete(null);
    router.refresh();
  }

  function replaceRegionComments(next: RegionCommentDraft[]) {
    regionCommentsRef.current = next;
    setRegionComments(next);
  }

  function selectImageForEdit(path: string) {
    const next = editImagePathRef.current === path ? null : path;
    editImagePathRef.current = next;
    setEditImagePath(next);
    setEditComposerOpen(Boolean(next));
    replaceRegionComments([]);
    editNoteRef.current = "";
    textareaRef.current?.focus();
  }

  function clearImageEdit() {
    editImagePathRef.current = null;
    setEditImagePath(null);
    setEditComposerOpen(false);
    replaceRegionComments([]);
    editNoteRef.current = "";
  }

  async function uploadHistoryImage(file: File) {
    if (!agent.agentId || uploadingHistoryImage) return;
    const mediaType =
      file.type === "image/png" || file.type === "image/jpeg" || file.type === "image/webp"
        ? file.type
        : "";
    if (!mediaType) {
      setUploadError("Upload a PNG, JPEG, or WebP image.");
      return;
    }
    if (file.size > HISTORY_UPLOAD_MAX_BYTES) {
      setUploadError("Use an image under 12 MB.");
      return;
    }
    setUploadError(null);
    setUploadingHistoryImage(true);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 60_000);
    try {
      const blob = await shrinkHistoryUpload(file);
      const body = new FormData();
      body.set("agentId", agent.agentId);
      body.set("file", blob, "history.jpg");
      const response = await fetch("/api/agent-history-upload", {
        method: "POST",
        body,
        signal: controller.signal,
      });
      const result = (await response.json()) as {
        ok?: boolean;
        message?: string;
        path?: string;
        runId?: string;
        createdAt?: string;
      };
      if (!response.ok || !result.ok || !result.path || !result.runId) {
        setUploadError(result.message || "This image could not be added to history.");
        return;
      }
      const previewUrl = URL.createObjectURL(blob);
      const thumbPath = agentMediaThumbnailPath(result.path);
      onSignedMediaByPathChange((current) => ({
        ...current,
        [result.path!]: previewUrl,
        ...(thumbPath ? { [thumbPath]: previewUrl } : {}),
      }));
      const uploaded = {
        runId: result.runId,
        path: result.path,
        type: "image" as const,
        createdAt: result.createdAt ?? new Date().toISOString(),
        pinned: true,
        generationPrompt: null,
      };
      setMediaPage((current) => {
        const page = current ?? {
          items: [],
          page: 1,
          pageSize: 5,
          totalCount: 0,
          hasPreviousPage: false,
          hasNextPage: false,
        };
        if (page.items.some((item) => item.path === uploaded.path)) return page;
        return {
          ...page,
          page: 1,
          items: [uploaded, ...page.items].slice(0, page.pageSize),
          totalCount: page.totalCount + 1,
          hasPreviousPage: false,
          hasNextPage: page.totalCount + 1 > page.pageSize,
        };
      });
      const agentId = agent.agentId;
      void listAgentGeneratedMediaPageAction({ agentId, page: 1 })
        .then((next) => {
          if (next.items.some((item) => item.path === result.path)) {
            setMediaPage(next);
          }
        })
        .catch(() => undefined);
    } catch {
      setUploadError("The upload did not finish. Try again.");
    } finally {
      window.clearTimeout(timer);
      setUploadingHistoryImage(false);
    }
  }

  async function changeMediaPage(page: number) {
    if (!agent.agentId || mediaPagePending) return;
    setMediaPagePending(true);
    const next = await listAgentGeneratedMediaPageAction({
      agentId: agent.agentId,
      page,
    });
    setMediaPage(next);
    setMediaPagePending(false);
  }

  async function toggleMediaPin(path: string, pinned: boolean) {
    if (pinningMediaPath) return;
    setPinError(null);
    setPinningMediaPath(path);
    const result = await setAgentGeneratedMediaPinAction(path, !pinned);
    setPinningMediaPath(null);
    if (!result.ok) {
      setPinError(result.message);
      return;
    }
    setPinOverrides((current) => ({ ...current, [path]: !pinned }));
    router.refresh();
  }

  function shownPinned(path: string, pinned: boolean) {
    return Object.prototype.hasOwnProperty.call(pinOverrides, path)
      ? pinOverrides[path]
      : pinned;
  }

  function autoResize(e: React.ChangeEvent<HTMLTextAreaElement>) {
    setDraft(e.target.value);
    const ta = e.target;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, 220)}px`;
  }

  function editMessageIntoComposer(
    text: string,
    extras?: { images?: string[]; sourcePath?: string | null },
  ) {
    const next = text.trim();
    const sourcePath = extras?.sourcePath?.trim() || "";
    const files = filesFromPreviewUrls(extras?.images ?? []);
    if (!next && !sourcePath && files.length === 0) return;
    if (next) setDraft(next);
    if (sourcePath) {
      editImagePathRef.current = sourcePath;
      setEditImagePath(sourcePath);
      setEditComposerOpen(true);
      replaceRegionComments([]);
      editNoteRef.current = "";
    }
    if (files.length > 0) setPendingFiles(files);
    requestAnimationFrame(() => {
      const ta = textareaRef.current;
      if (!ta) return;
      ta.focus();
      if (!next) return;
      ta.style.height = "auto";
      ta.style.height = `${Math.min(ta.scrollHeight, 220)}px`;
      const end = next.length;
      ta.setSelectionRange(end, end);
    });
  }

  function attachChatFiles(list: FileList | null) {
    const files = [...(list ?? [])].slice(0, 2);
    if (fileRef.current) fileRef.current.value = "";
    for (const file of files) {
      const mediaType =
        file.type === "image/png" || file.type === "image/jpeg" || file.type === "image/webp"
          ? file.type
          : "";
      if (!mediaType) {
        setAttachmentError("Attach a PNG, JPEG, or WebP image.");
        continue;
      }
      if (file.size > 6 * 1024 * 1024) {
        setAttachmentError("Use an image under 6 MB.");
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const url = typeof reader.result === "string" ? reader.result : "";
        const base64 = url.split(",")[1] ?? "";
        if (!base64) return;
        setPendingFiles((current) =>
          [...current, { name: file.name, mediaType, base64, url }].slice(0, 2),
        );
        setAttachmentError(null);
      };
      reader.readAsDataURL(file);
    }
  }

  function submitPrompt(rawPrompt?: string) {
    const fromSuggestion = typeof rawPrompt === "string";
    const typed = (rawPrompt ?? draft).trim();
    const files = pendingFiles.map(({ name, mediaType, base64 }) => ({
      name,
      mediaType,
      base64,
    }));
    if (files.length > 0) chatFilesRef.current = files;
    const note =
      typed ||
      (chatFilesRef.current.length > 0 ? "Use the attached image as a reference." : "");
    const regions = readyRegionComments(regionCommentsRef.current);
    // Suggestion chips must still send after a generation while media URLs resolve.
    if (
      (!note && regions.length === 0) ||
      isPending ||
      state.outcome === "ready" ||
      (!fromSuggestion && latestAwaitingMedia)
    ) {
      return;
    }
    editNoteRef.current = note;
    const prompt = regions.length
      ? composeImageRegionEditRequest(regions, note)
      : note;

    const data = new FormData();
    data.set(
      "agent_key",
      brandChat
        ? "SECURE_CHAT"
        : isImageAgent
          ? "IMAGE_GENERATOR"
          : isVideoAgent
            ? "VIDEO_GENERATOR"
            : agent.key,
    );
    if (brandChat) data.set("brand_chat", "1");
    if (vipSkillKey) data.set("vip_skill_key", vipSkillKey);
    data.set(
      "prompt",
      regions.length ? note || EDIT_MARKED_AREAS_PROMPT : note,
    );
    if (regions.length > 0) {
      data.set("edit_regions", JSON.stringify(regions));
    }
    if (brandChat || isVisualAgent) {
      data.set("skill_phase", "resolve");
    }
    const excludeIds = hiddenRunIds.filter((id) => id !== state.runId);
    if (excludeIds.length > 0) {
      data.set("exclude_run_ids", JSON.stringify(excludeIds));
    }
    if (chatSince) data.set("chat_since", chatSince);
    if (chatFilesRef.current.length > 0) {
      data.set("chat_attachments", JSON.stringify(chatFilesRef.current));
    }
    if (editImagePathRef.current) {
      data.set("edit_image_path", editImagePathRef.current);
    }
    data.set("text_model", textModel);
    if (showImageModels) {
      data.set("image_model", selectedImageModel);
      data.set("image_aspect_ratio", imageAspectRatio);
    }
    if (showVideoModels) {
      data.set("video_model", videoModel);
      data.set("video_quality", videoQuality);
      data.set("video_duration_seconds", String(videoDurationSeconds));
      data.set("video_aspect_ratio", videoAspectRatio);
      if (isVideoAgent) {
        console.info("[director] video submit", {
          videoModel,
          videoQuality,
          videoDurationSeconds,
          videoAspectRatio,
          agentKey: agent.key,
        });
      }
    }

    generationRequestRef.current = null;
    setChatPhase(brandChat || isVisualAgent ? "asking" : "thinking");
    const openAnswer = state.answer?.trim() ?? "";
    if (state.status === "success" && openAnswer && !historyHasLatest) {
      const openPrompt = submittedPrompt?.trim() ?? "";
      const openSentAt = submittedAtRef.current;
      setKeptTurns((current) =>
        current.some((turn) => turn.answer.trim() === openAnswer)
          ? current
          : [...current, { prompt: openPrompt, answer: openAnswer, sentAt: openSentAt }],
      );
    }
    const sentAt = new Date().toISOString();
    const previewUrls = pendingFiles.map((file) => file.url);
    if (previewUrls.length > 0) {
      setSentAttachmentPreviews((current) => ({ ...current, [sentAt]: previewUrls }));
    }
    submittedAtRef.current = sentAt;
    setSubmittedAt(sentAt);
    if (socialSheet) {
      setSocialClicks((current) => {
        const next = [...current, { prompt, sentAt }].slice(-80);
        writeSocialClicks(pageKey, next);
        return next;
      });
    }
    data.set("sent_at", sentAt);
    setSubmittedPrompt(prompt);
    if (editImagePathRef.current) {
      setSubmittedEditPath(editImagePathRef.current);
      setEditComposerOpen(false);
    }
    setDraft("");
    setPendingFiles([]);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
    startTransition(() => {
      formAction(data);
    });
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submitPrompt();
    }
  }

  const isEmpty =
    visibleConversation.length === 0 &&
    !latestTurnVisible &&
    !showPendingTurn &&
    !showFailedTurn;

  const artifactRail = brandChat
    ? null
    : agentArtifactRail({
        agentKey: agent.key,
        vipSkillKey,
        skillRuntime,
      });
  useEffect(() => {
    if (
      state.status !== "success" ||
      !state.fileHtml?.trim() ||
      !state.runId
    ) {
      return;
    }
    onKeepGeneratedFile?.({
      id: state.runId,
      html: state.fileHtml,
      createdAt: new Date().toISOString(),
    });
    // Keep only the latest completed file; parent stores the full list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.fileHtml, state.runId, state.status]);

  const generatedFiles = useMemo(() => {
    const byId = new Map<
      string,
      {
        id: string;
        html: string;
        createdAt: string | null;
        path: string;
        pinned: boolean;
      }
    >();
    const rememberFile = (
      id: string,
      html: string,
      createdAt: string | null,
      path = "",
      pinned = false,
    ) => {
      if (!html.trim() || removedHistoryIds.includes(id)) return;
      const current = byId.get(id);
      byId.set(id, {
        id,
        html,
        createdAt: current?.createdAt ?? createdAt,
        path: path || current?.path || "",
        pinned: pinned || Boolean(current?.pinned),
      });
    };
    for (const item of keptGeneratedFiles) {
      rememberFile(item.id, item.html, item.createdAt);
    }
    for (const run of runHistory) {
      if (!run.fileHtml?.trim()) continue;
      const path = run.filePath || `${run.brandId}/${run.id}/document.html`;
      rememberFile(
        run.id,
        run.fileHtml,
        run.createdAt,
        path,
        Boolean(run.pinnedPaths?.includes(path)),
      );
    }
    for (const run of railMediaHistory) {
      if (!run.fileHtml?.trim()) continue;
      const path = run.filePath || `${run.brandId}/${run.id}/document.html`;
      rememberFile(
        run.id,
        run.fileHtml,
        run.createdAt,
        path,
        Boolean(run.pinnedPaths?.includes(path)),
      );
    }
    if (state.fileHtml?.trim() && state.runId && state.status === "success") {
      const current = byId.get(state.runId);
      rememberFile(
        state.runId,
        state.fileHtml,
        current?.createdAt ?? new Date().toISOString(),
        current?.path,
        current?.pinned,
      );
    }
    return Array.from(byId.values())
      .map((item) => ({
        ...item,
        pinned: item.path ? shownPinned(item.path, item.pinned) : false,
      }))
      .sort((left, right) => {
        if (left.pinned !== right.pinned) return left.pinned ? -1 : 1;
        const leftTime = left.createdAt ? Date.parse(left.createdAt) : Date.now();
        const rightTime = right.createdAt
          ? Date.parse(right.createdAt)
          : Date.now();
        return rightTime - leftTime;
      });
  }, [
    keptGeneratedFiles,
    pinOverrides,
    railMediaHistory,
    removedHistoryIds,
    runHistory,
    state.fileHtml,
    state.runId,
    state.status,
  ]);
  const generatedPublications = useMemo(() => {
    const byId = new Map<
      string,
      {
        id: string;
        url: string;
        createdAt: string | null;
        files: NonNullable<AgentRunHistoryItem["publicationFiles"]>;
        imagePath: string;
        pinned: boolean;
      }
    >();
    const remember = (
      id: string,
      url: string,
      createdAt: string | null,
      files: NonNullable<AgentRunHistoryItem["publicationFiles"]>,
      imagePath: string,
      pinned: boolean,
    ) => {
      if (!id || removedHistoryIds.includes(id) || (!url && files.length === 0)) {
        return;
      }
      const current = byId.get(id);
      if (!current) {
        byId.set(id, { id, url, createdAt, files, imagePath, pinned });
        return;
      }
      byId.set(id, {
        id,
        url: current.url || url,
        createdAt: current.createdAt ?? createdAt,
        files: current.files.length > 0 ? current.files : files,
        imagePath: current.imagePath || imagePath,
        pinned: current.pinned || pinned,
      });
    };
    const rememberRun = (run: AgentRunHistoryItem) => {
      const imagePath = run.imagePaths[0] ?? "";
      const files = run.publicationFiles ?? [];
      const pinPath = imagePath || files[0]?.path || "";
      remember(
        run.id,
        imagePath ? signedMediaByPath[imagePath] ?? "" : "",
        run.createdAt,
        files,
        imagePath,
        Boolean(pinPath && run.pinnedPaths?.includes(pinPath)),
      );
    };
    for (const run of runHistory) rememberRun(run);
    for (const run of railMediaHistory) rememberRun(run);
    const latestPath = state.imagePaths?.[0] ?? "";
    if (state.runId && state.status === "success") {
      const files = state.publicationFiles ?? [];
      remember(
        state.runId,
        latestPath ? signedMediaByPath[latestPath] ?? "" : "",
        byId.get(state.runId)?.createdAt ?? new Date().toISOString(),
        files,
        latestPath,
        false,
      );
    }
    return Array.from(byId.values())
      .map((item) => {
        const pinPath = item.imagePath || item.files[0]?.path || "";
        return {
          ...item,
          pinned: pinPath ? shownPinned(pinPath, item.pinned) : false,
        };
      })
      .sort((left, right) => {
        if (left.pinned !== right.pinned) return left.pinned ? -1 : 1;
        const leftTime = left.createdAt ? Date.parse(left.createdAt) : Date.now();
        const rightTime = right.createdAt
          ? Date.parse(right.createdAt)
          : Date.now();
        return rightTime - leftTime;
      });
  }, [
    pinOverrides,
    railMediaHistory,
    removedHistoryIds,
    runHistory,
    signedMediaByPath,
    state.imagePaths,
    state.publicationFiles,
    state.runId,
    state.status,
  ]);
  const showMediaRail = artifactRail === "media";
  const showFileRail = artifactRail === "file";
  const showPublicationRail = artifactRail === "publication";
  const filePageCount = Math.max(
    1,
    Math.ceil(generatedFiles.length / GENERATED_MEDIA_PAGE_SIZE),
  );
  const publicationPageCount = Math.max(
    1,
    Math.ceil(generatedPublications.length / GENERATED_MEDIA_PAGE_SIZE),
  );
  const safeFilePage = Math.min(fileHistoryPage, filePageCount);
  const safePublicationPage = Math.min(
    publicationHistoryPage,
    publicationPageCount,
  );
  const pagedGeneratedFiles = generatedFiles.slice(
    (safeFilePage - 1) * GENERATED_MEDIA_PAGE_SIZE,
    safeFilePage * GENERATED_MEDIA_PAGE_SIZE,
  );
  const pagedGeneratedPublications = generatedPublications.slice(
    (safePublicationPage - 1) * GENERATED_MEDIA_PAGE_SIZE,
    safePublicationPage * GENERATED_MEDIA_PAGE_SIZE,
  );

  return (
    <div className="-m-4 relative flex h-[calc(100svh-68px)] overflow-hidden bg-white text-foreground">
      <aside className="flex w-60 shrink-0 flex-col border-r border-black/5 bg-white">
        <div className="px-3 pt-4">
          <Button
            aria-label={t("studio.newChat")}
            className="h-9 gap-0 rounded-md bg-transparent p-0 text-sm font-medium leading-5 tracking-normal text-[#0A0A0A] shadow-none hover:bg-transparent hover:text-[#0A0A0A]"
            disabled={isPending}
            onClick={() => {
              onStartNewChat([
                ...runHistory.map((run) => run.id),
                ...(state.runId ? [state.runId] : []),
              ]);
            }}
            type="button"
            variant="ghost"
          >
            <span className="flex size-9 items-center justify-center rounded-[39px] bg-[#F5F5F5] shadow-xs">
              <PlusIcon className="size-4" />
            </span>
            <span className="flex h-9 items-center rounded-md bg-transparent pl-[5px] pr-4">
              {t("studio.newChat")}
            </span>
          </Button>
        </div>
        <nav
          aria-label={t("studio.chats")}
          className="scrollbar-hide mt-2 flex-1 overflow-y-auto px-2 pb-4"
        >
          {chats.length === 0 ? (
            <p className="px-2 py-6 text-xs text-muted-foreground">
              {t("studio.chatsEmpty")}
            </p>
          ) : (
            <div className="flex flex-col gap-0.5">
              {chats.map((chat) => {
                const active = chat.id === activeChatId;
                const rtl = /[\u0600-\u06FF]/.test(chat.title);
                return (
                  <div
                    className={cn(
                      "group flex items-center gap-1 rounded-lg px-1.5 py-1",
                      active ? "bg-[#F5F5F5]" : "hover:bg-muted/60",
                    )}
                    key={chat.id}
                  >
                    <button
                      className={cn(
                        "min-w-0 flex-1 truncate px-1 py-1 text-left text-[13px] text-muted-foreground hover:text-foreground",
                        active && "font-medium text-foreground",
                        rtl && "text-right",
                      )}
                      dir={rtl ? "rtl" : "ltr"}
                      disabled={isPending}
                      onClick={() => onOpenChat(chat.id)}
                      title={chat.title}
                      type="button"
                    >
                      {chat.title}
                    </button>
                    <button
                      aria-label={chat.pinned ? "Unpin chat" : "Pin chat"}
                      className={cn(
                        "rounded p-1 text-muted-foreground/50 hover:text-foreground",
                        chat.pinned && "text-foreground",
                      )}
                      onClick={() => onPinChat(chat.id, !chat.pinned)}
                      type="button"
                    >
                      <PinIcon className="size-3.5" />
                    </button>
                    <button
                      aria-label="Delete chat"
                      className="rounded p-1 text-muted-foreground/50 hover:text-destructive"
                      disabled={isPending}
                      onClick={() => onDeleteChat(chat.id)}
                      type="button"
                    >
                      <Trash2Icon className="size-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </nav>
      </aside>
      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        <div
          ref={scrollRef}
          className="scrollbar-thin flex-1 overflow-y-auto px-4 pb-8 pt-8 sm:px-8"
        >
          <div
            className={cn(
              "mx-auto flex min-h-full w-full flex-col",
              chatShellClass,
            )}
          >
            {isEmpty ? null : (
              <div
                className={cn(
                  "flex w-full flex-1 flex-col justify-end gap-8",
                  chatColumnClass,
                )}
              >
                {visibleConversation.map((run, index) => {
                  const hidden = new Set(removedMediaPaths);
                  const previousPrompt =
                    visibleConversation[index - 1]?.promptExcerpt.trim() ?? "";
                  const continuesPrevious =
                    previousPrompt.length > 0 &&
                    run.promptExcerpt.trim() === previousPrompt &&
                    (run.imagePaths.length > 0 || run.videoPaths.length > 0);
                  const imagePaths =
                    run.id === state.runId
                      ? Array.from(
                          new Set([
                            ...run.imagePaths,
                            ...(state.imagePaths ?? []),
                          ]),
                        )
                      : run.imagePaths;
                  const videoPaths =
                    run.id === state.runId
                      ? Array.from(
                          new Set([
                            ...run.videoPaths,
                            ...(state.videoPaths ?? []),
                          ]),
                        )
                      : run.videoPaths;
                  const awaitingMedia =
                    run.id === state.runId &&
                    mediaPathsAwaitingUrl(
                      [...imagePaths, ...videoPaths],
                      signedMediaByPath,
                    );
                  const answer =
                    awaitingMedia &&
                    !imagePaths.some((path) => Boolean(signedMediaByPath[path])) &&
                    !videoPaths.some((path) => Boolean(signedMediaByPath[path]))
                      ? ""
                      : skillReplyForConversation(run.answerExcerpt, index === 0);
                  const fileHtml =
                    run.id === state.runId
                      ? (state.fileHtml ?? run.fileHtml)
                      : run.fileHtml;
                  return (
                    <div
                      key={run.id}
                      className="flex w-full flex-col"
                      style={{ order: visualOrder.get(run.id) ?? 0 }}
                    >
                    <ConversationTurn
                      prompt={continuesPrevious ? "" : run.promptExcerpt}
                      userImages={withSourceImage(
                        turnAttachmentImages(
                          sentAttachmentPreviews,
                          run.startedAt,
                          run.chatPreviews,
                        ),
                        run.editImagePath,
                        signedMediaByPath,
                      )}
                      answer={answer}
                      pending={
                        awaitingMedia &&
                        !imagePaths.some((path) =>
                          Boolean(signedMediaByPath[path]),
                        ) &&
                        !videoPaths.some((path) =>
                          Boolean(signedMediaByPath[path]),
                        )
                      }
                      pendingLabel="Generating"
                      model={run.model}
                      sources={run.sources}
                      createdAt={run.createdAt}
                      fileHtml={fileHtml}
                      images={toSignedMediaItems(
                        imagePaths,
                        "image",
                        signedMediaByPath,
                        hidden,
                        run.createdAt,
                        false,
                        run.mediaPrompt?.trim() ||
                          mediaPromptByRunId.get(run.id) ||
                          null,
                      )}
                      videos={toSignedMediaItems(
                        videoPaths,
                        "video",
                        signedMediaByPath,
                        hidden,
                        run.createdAt,
                        false,
                        run.mediaPrompt?.trim() ||
                          mediaPromptByRunId.get(run.id) ||
                          null,
                      )}
                      deletingMediaPath={deletingMediaPath}
                      onDeleteMedia={requestDeleteMedia}
                      onOpenLightbox={openLightboxForMedia}
                      onSelectForEdit={selectImageForEdit}
                      selectedEditPath={editImagePath}
                      onPickSuggestion={
                        visualSlots.at(-1)?.key === run.id
                          ? submitPrompt
                          : undefined
                      }
                      onEditMessage={(text) =>
                        editMessageIntoComposer(text, {
                          images: turnAttachmentImages(
                            sentAttachmentPreviews,
                            run.startedAt,
                            run.chatPreviews,
                          ),
                          sourcePath: run.editImagePath,
                        })
                      }
                    />
                    </div>
                  );
                })}
                {keptVisible.map((turn, index) => (
                  <div
                    key={turn.answer}
                    className="flex w-full flex-col"
                    style={{ order: visualOrder.get(`kept:${index}:${turn.answer}`) ?? 0 }}
                  >
                  <ConversationTurn
                    prompt={turn.prompt}
                    userImages={turnAttachmentImages(
                      sentAttachmentPreviews,
                      turn.sentAt,
                    )}
                    answer={turn.answer}
                    model={null}
                    sources={[]}
                    createdAt={null}
                    onPickSuggestion={
                      visualSlots.at(-1)?.key === `kept:${index}:${turn.answer}`
                        ? submitPrompt
                        : undefined
                    }
                  />
                  </div>
                ))}
                {showPendingTurn || showFailedTurn || latestTurnVisible ? (
                  <div
                    ref={latestTurnRef}
                    className="flex w-full scroll-mb-36 flex-col gap-8"
                    style={{ order: visualOrder.get("live") ?? 0 }}
                  >
                {showPendingTurn || showFailedTurn ? (
                  <ConversationTurn
                    prompt={submittedRepeatsHistory ? "" : (submittedPrompt ?? "")}
                    userImages={
                      submittedRepeatsHistory
                        ? undefined
                        : withSourceImage(
                            turnAttachmentImages(sentAttachmentPreviews, submittedAt),
                            submittedEditPath,
                            signedMediaByPath,
                          )
                    }
                    answer={showFailedTurn ? (state.message ?? "") : ""}
                    model={null}
                    sources={[]}
                    createdAt={null}
                    pending={showPendingTurn && !hasSignedLatestMedia}
                    pendingLabel={pendingLabel}
                    skillLines={skillLines}
                    emphasizeLatest
                    images={toSignedMediaItems(
                      (state.imagePaths ?? []).filter(
                        (path) => !historyMediaPaths.has(path),
                      ),
                      "image",
                      signedMediaByPath,
                      new Set(removedMediaPaths),
                      null,
                      false,
                      state.generationPrompt?.trim() || activeGenerationPrompt,
                    )}
                    videos={toSignedMediaItems(
                      (state.videoPaths ?? []).filter(
                        (path) => !historyMediaPaths.has(path),
                      ),
                      "video",
                      signedMediaByPath,
                      new Set(removedMediaPaths),
                      null,
                      false,
                      state.generationPrompt?.trim() || activeGenerationPrompt,
                    )}
                    deletingMediaPath={deletingMediaPath}
                    onDeleteMedia={requestDeleteMedia}
                    onOpenLightbox={openLightboxForMedia}
                    onSelectForEdit={selectImageForEdit}
                    selectedEditPath={editImagePath}
                    onEditMessage={(text) =>
                      editMessageIntoComposer(text, {
                        images: turnAttachmentImages(sentAttachmentPreviews, submittedAt),
                        sourcePath: submittedEditPath,
                      })
                    }
                  />
                ) : null}
                {latestTurnVisible ? (
                  <ConversationTurn
                    prompt={submittedRepeatsHistory ? "" : (submittedPrompt ?? "")}
                    userImages={
                      submittedRepeatsHistory
                        ? undefined
                        : withSourceImage(
                            turnAttachmentImages(sentAttachmentPreviews, submittedAt),
                            submittedEditPath,
                            signedMediaByPath,
                          )
                    }
                    answer={skillReplyForConversation(
                      state.answer ?? "",
                      visibleConversation.length === 0,
                    )}
                    model={null}
                    sources={state.sources ?? []}
                    createdAt={null}
                    fileHtml={state.fileHtml}
                    images={toSignedMediaItems(
                      (state.imagePaths ?? []).filter(
                        (path) => !historyMediaPaths.has(path),
                      ),
                      "image",
                      signedMediaByPath,
                      new Set(removedMediaPaths),
                      null,
                      false,
                      state.generationPrompt?.trim() ||
                        activeGenerationPrompt,
                    )}
                    videos={toSignedMediaItems(
                      (state.videoPaths ?? []).filter(
                        (path) => !historyMediaPaths.has(path),
                      ),
                      "video",
                      signedMediaByPath,
                      new Set(removedMediaPaths),
                      null,
                      false,
                      state.generationPrompt?.trim() ||
                        activeGenerationPrompt,
                    )}
                    deletingMediaPath={deletingMediaPath}
                    onDeleteMedia={requestDeleteMedia}
                    emphasizeLatest
                    onOpenLightbox={openLightboxForMedia}
                    onSelectForEdit={selectImageForEdit}
                    selectedEditPath={editImagePath}
                    onPickSuggestion={
                      visualSlots.at(-1)?.key === "live" ? submitPrompt : undefined
                    }
                    onEditMessage={(text) =>
                      editMessageIntoComposer(text, {
                        images: turnAttachmentImages(sentAttachmentPreviews, submittedAt),
                        sourcePath: submittedEditPath,
                      })
                    }
                  />
                ) : null}
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </div>

        <div
          className={cn(
            "px-4 sm:px-8",
            isEmpty
              ? "absolute inset-x-0 top-1/2 -translate-y-1/2"
              : "sticky bottom-0 bg-linear-to-t from-white via-white to-white/0 pb-4 pt-8",
          )}
        >
          <div
            className={cn(
              "mx-auto flex w-full flex-col",
              isEmpty ? chatColumnClass : chatShellClass,
            )}
          >
            {isEmpty ? (
              <EmptyChatWelcome
                agentKey={agent.key}
                agentName={agentName}
                brandChat={brandChat}
                brandName={brandName}
                skillRuntime={skillRuntime}
                vipSkillKey={vipSkillKey}
              />
            ) : null}

            {promptEditsLatest ? (
              <p
                className={cn(
                  "mb-2 w-full text-center text-[12px] text-muted-foreground",
                  chatColumnClass,
                )}
              >
                The next message edits the latest image. Title, description, and
                scenario are confirmed before it is generated.
              </p>
            ) : null}

            <div
              className={cn(
                "w-full rounded-[24px] bg-[rgba(0,31,189,0.03)] p-[4px] shadow-[0_0_20px_rgba(16,16,89,0.04),0_16px_50px_rgba(16,16,89,0.17)] outline outline-1 outline-white/90 backdrop-blur-[24px]",
                chatColumnClass,
              )}
            >
              <form
                ref={formRef}
                action={formAction}
                onSubmit={(event) => {
                  event.preventDefault();
                  submitPrompt();
                }}
                className="flex min-h-[88px] flex-col justify-between rounded-[20px] bg-white px-2 py-2"
              >
                <input name="agent_key" type="hidden" value={agent.key} />
                {brandChat ? (
                  <input name="brand_chat" type="hidden" value="1" />
                ) : null}
                {vipSkillKey ? (
                  <input name="vip_skill_key" type="hidden" value={vipSkillKey} />
                ) : null}
                {showTextModels ? (
                  <input name="text_model" type="hidden" value={textModel} />
                ) : null}
                {showImageModels ? (
                  <>
                    <input name="image_model" type="hidden" value={selectedImageModel} />
                    <input
                      name="image_aspect_ratio"
                      type="hidden"
                      value={imageAspectRatio}
                    />
                  </>
                ) : null}
                {showVideoModels ? (
                  <>
                    <input name="video_model" type="hidden" value={videoModel} />
                    <input
                      name="video_quality"
                      type="hidden"
                      value={videoQuality}
                    />
                    <input
                      name="video_duration_seconds"
                      type="hidden"
                      value={String(videoDurationSeconds)}
                    />
                    <input
                      name="video_aspect_ratio"
                      type="hidden"
                      value={videoAspectRatio}
                    />
                  </>
                ) : null}

                {state.status === "error" && state.message ? (
                  <p className="px-3 pt-1 text-xs text-destructive">
                    {state.message}
                  </p>
                ) : null}

                {attachmentError ? (
                  <p className="px-3 pt-1 text-xs text-destructive">{attachmentError}</p>
                ) : null}

                {editImagePath ? (
                  signedMediaByPath[editImagePath] && editComposerOpen ? (
                    <div className="px-1 pt-1">
                      <div className="mb-2 flex justify-end">
                        <button
                          type="button"
                          className="text-sm font-medium"
                          onClick={clearImageEdit}
                        >
                          Cancel edit
                        </button>
                      </div>
                      <ImageRegionEditor
                        comments={regionComments}
                        onChange={replaceRegionComments}
                        src={signedMediaByPath[editImagePath]}
                      />
                    </div>
                  ) : (
                    <div className="mb-1 flex items-center justify-between gap-3 px-3 py-1 text-sm">
                      <span>Editing this image. The next message changes it.</span>
                      <button
                        type="button"
                        className="shrink-0 font-medium"
                        onClick={clearImageEdit}
                      >
                        Cancel
                      </button>
                    </div>
                  )
                ) : null}

                {pendingFiles.length > 0 ? (
                  <div className="flex gap-2 px-2 pt-1">
                    {pendingFiles.map((file) => (
                      <button
                        key={`${file.name}-${file.base64.slice(0, 12)}`}
                        type="button"
                        className="relative"
                        aria-label={`Remove ${file.name}`}
                        onClick={() =>
                          setPendingFiles((current) =>
                            current.filter((item) => item !== file),
                          )
                        }
                      >
                        <img
                          alt={file.name}
                          src={file.url}
                          className="size-14 rounded-md object-cover"
                        />
                      </button>
                    ))}
                  </div>
                ) : null}

                <Textarea
                  ref={textareaRef}
                  id="agent-run-prompt"
                  name="prompt"
                  placeholder={
                    editImagePath
                      ? "Add a note, or draw on the picture to comment on an area."
                      : promptEditsLatest
                        ? "Describe a change to the latest image"
                        : brandChat
                        ? t("studio.askBrand", { brand: brandName })
                        : getPlaceholder(agentName, mentionTags)
                  }
                  rows={1}
                  value={draft}
                  disabled={isPending}
                  onChange={autoResize}
                  onKeyDown={onKeyDown}
                  className="max-h-40 min-h-8 resize-none border-0 bg-transparent px-3 py-1.5 text-[13px] shadow-none focus-visible:ring-0"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      aria-label={t("studio.attach")}
                      className="flex size-[30px] items-center justify-center rounded-full bg-[#F5F5F5] text-[#0A0A0A]"
                      disabled={isPending}
                      onClick={() => fileRef.current?.click()}
                    >
                      <PaperclipIcon className="size-3.5" />
                    </button>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      onChange={(event) => attachChatFiles(event.target.files)}
                    />
                    {showTextModels ? (
                      <ModelPill
                        icon={BotIcon}
                        value={textModel}
                        onChange={(v) => {
                          const next = v as TextModelId;
                          setTextModel(next);
                          writePageModel(pageKey, "text", next);
                        }}
                        options={textOptions}
                        ariaLabel="LLM model"
                      />
                    ) : null}
                    {showImageModels ? (
                      <>
                        <ModelPill
                          icon={ImageIcon}
                          value={selectedImageModel}
                          onChange={(v) => {
                            const next = v as ImageModelId;
                            setImageModel(next);
                            writePageModel(pageKey, "image", next);
                          }}
                          options={imageOptions}
                          ariaLabel="Image model"
                        />
                        <ModelPill
                          icon={RectangleHorizontal}
                          value={imageAspectRatio}
                          onChange={(value) => {
                            sizeTouched.current = true;
                            setImageAspectRatio(value);
                          }}
                          options={IMAGE_SIZE_OPTIONS.map((option) => ({
                            id: option.id,
                            label: option.label,
                          }))}
                          ariaLabel="Image size"
                        />
                      </>
                    ) : null}
                    {showVideoModels ? (
                      <>
                        <ModelPill
                          icon={VideoIcon}
                          value={videoModel}
                          onChange={(v) => {
                            const next = v as VideoModelId;
                            setVideoModel(next);
                            writePageModel(pageKey, "video", next);
                            setVideoQuality((current) =>
                              coerceVideoQuality(current, next),
                            );
                            setVideoDurationSeconds((current) =>
                              coerceVideoDurationSeconds(current, next),
                            );
                            setVideoAspectRatio((current) =>
                              coerceVideoAspectRatio(current, next),
                            );
                          }}
                          options={videoOptions}
                          ariaLabel="Video model"
                        />
                        <ModelPill
                          icon={RectangleHorizontal}
                          value={videoAspectRatio}
                          onChange={(v) =>
                            setVideoAspectRatio(
                              coerceVideoAspectRatio(v, videoModel),
                            )
                          }
                          options={videoAspectOptions}
                          ariaLabel="Dimension"
                        />
                        <ModelPill
                          icon={SparklesIcon}
                          value={videoQuality}
                          onChange={(v) =>
                            setVideoQuality(coerceVideoQuality(v, videoModel))
                          }
                          options={VIDEO_QUALITIES.map((option) => ({
                            id: option.id,
                            label: option.name,
                            disabled:
                              coerceVideoQuality(option.id, videoModel) !==
                              option.id,
                          }))}
                          ariaLabel="Quality"
                        />
                        {hideVideoDuration ? null : (
                          <ModelPill
                            icon={TimerIcon}
                            value={String(videoDurationSeconds)}
                            onChange={(v) =>
                              setVideoDurationSeconds(
                                coerceVideoDurationSeconds(v, videoModel),
                              )
                            }
                            options={getVideoDurationOptions(videoModel).map(
                              (seconds) => ({
                                id: String(seconds),
                                label: `${seconds}s`,
                              }),
                            )}
                            ariaLabel="Duration"
                          />
                        )}
                      </>
                    ) : null}
                  </div>
                  <ComposerSubmitButton
                    disabled={
                      (draft.trim().length === 0 &&
                        pendingFiles.length === 0 &&
                        chatFilesRef.current.length === 0 &&
                        readyRegionComments(regionComments).length === 0) ||
                      state.outcome === "ready" ||
                      latestAwaitingMedia
                    }
                    pending={
                      isPending || state.outcome === "ready" || latestAwaitingMedia
                    }
                    pendingLabel={pendingLabel || "Working"}
                  />
                </div>
              </form>
            </div>

            {isEmpty ? (
              <p
                className={cn(
                  "mt-3 w-full text-center text-[11px] text-muted-foreground",
                  chatColumnClass,
                )}
              >
                Use outputs as creative drafts. Verify important brand details.
              </p>
            ) : null}
          </div>
        </div>
      </main>

      {showMediaRail ? (
        <aside
          className={cn(
            "z-20 flex h-full min-h-0 w-[min(17.5rem,calc(100vw-1.5rem))] flex-col overflow-hidden border-l border-black/10 bg-white",
            generatedMediaHistory.length === 0 && !historyLoading
              ? "hidden md:flex md:w-[280px] md:shrink-0"
              : "absolute inset-y-0 right-0 md:static md:w-[280px] md:shrink-0",
          )}
        >
          <div className="flex items-center justify-between gap-2 px-4 py-3">
            <h4 className="text-sm font-semibold">{GENERATED_HISTORY_TITLE}</h4>
            <button
              type="button"
              aria-label="Upload image"
              className="inline-flex items-center gap-1 rounded-md border border-black/10 px-2 py-1 text-[11px] font-medium hover:bg-muted disabled:opacity-50"
              disabled={uploadingHistoryImage || !agent.agentId}
              onClick={() => historyUploadRef.current?.click()}
            >
              {uploadingHistoryImage ? (
                <InlineLoader label="Uploading" size={12} />
              ) : (
                <UploadIcon className="size-3.5" />
              )}
              Upload
            </button>
            <input
              ref={historyUploadRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void uploadHistoryImage(file);
              }}
            />
          </div>
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-3">
            {deleteError ? (
              <p className="px-1 pb-1 text-[11px] text-destructive">
                {deleteError}
              </p>
            ) : null}
            {uploadError ? (
              <p className="px-1 pb-1 text-[11px] text-destructive">{uploadError}</p>
            ) : null}
            {pinError ? (
              <p className="px-1 pb-1 text-[11px] text-destructive">{pinError}</p>
            ) : null}
            {historyLoading ? (
              <HistoryMediaSkeleton count={historyPlaceholderCount} />
            ) : generatedMediaHistory.length === 0 ? (
              <p className="rounded-lg border border-dashed px-3 py-4 text-xs text-muted-foreground">
                No generated image or video yet.
              </p>
            ) : (
              generatedMediaHistory.map((item, index) => (
                <div
                  key={`${item.type}-${item.path}`}
                  className={cn(
                    "relative overflow-hidden rounded-lg border bg-background",
                    editImagePath === item.path && "ring-2 ring-neutral-950",
                  )}
                  style={{ borderColor: "var(--bv-line)" }}
                >
                  <button
                    type="button"
                    className="flex w-full flex-col items-center text-left"
                    aria-label={item.type === "image" ? "Preview image" : "Preview video"}
                    onClick={() =>
                      openLightboxForMedia(
                        generatedMediaHistory.map((entry) => ({
                          type: entry.type,
                          url: entry.url,
                          prompt: entry.prompt,
                        })),
                        index,
                      )
                    }
                  >
                    <HistoryMediaPreview
                      alt={
                        item.type === "image"
                          ? `Generated image ${index + 1}`
                          : `Generated video ${index + 1}`
                      }
                      kind={item.type}
                      src={item.thumbUrl}
                    />
                    <div className="flex w-full items-center justify-between px-2 py-1.5 text-[11px]">
                      <span className="inline-flex items-center gap-1 text-muted-foreground">
                        {item.type === "image" ? (
                          <ImageIcon className="size-3" />
                        ) : (
                          <VideoIcon className="size-3" />
                        )}
                        {item.type === "image" ? "Image" : "Video"}
                      </span>
                      <span className="text-muted-foreground">
                        {item.createdAt ? formatTime(item.createdAt) : "now"}
                      </span>
                    </div>
                  </button>
                  {item.type === "image" ? (
                    <MediaEditButton
                      active={editImagePath === item.path}
                      label={
                        editImagePath === item.path
                          ? "Stop editing this image"
                          : "Edit image"
                      }
                      onEdit={() => selectImageForEdit(item.path)}
                    />
                  ) : null}
                  <MediaPinButton
                    className={item.type === "image" ? "left-9" : "left-1.5"}
                    label={
                      item.pinned
                        ? `Unpin ${item.type}`
                        : `Pin ${item.type}`
                    }
                    pinned={item.pinned}
                    pinning={pinningMediaPath === item.path}
                    onPin={() => void toggleMediaPin(item.path, item.pinned)}
                  />
                  <MediaDownloadButton
                    label={
                      item.type === "image" ? "Download image" : "Download video"
                    }
                    name={mediaDownloadName(item.path, item.type)}
                    url={item.url}
                  />
                  <MediaDeleteButton
                    deleting={deletingMediaPath === item.path}
                    label={
                      item.type === "image" ? "Delete image" : "Delete video"
                    }
                    onDelete={() => requestDeleteMedia(item.path, item.type)}
                  />
                </div>
              ))
            )}
          </div>
          {mediaPage && (generatedMediaHistory.length > 0 || historyLoading) ? (
            <HistoryPager
              page={mediaPage.page}
              pageCount={Math.max(
                1,
                Math.ceil(mediaPage.totalCount / mediaPage.pageSize),
              )}
              pending={mediaPagePending}
              onPage={(page) => void changeMediaPage(page)}
            />
          ) : null}
        </aside>
      ) : null}

      {showFileRail ? (
        <aside
          className={cn(
            "z-20 flex h-full min-h-0 w-[min(17.5rem,calc(100vw-1.5rem))] flex-col overflow-hidden border-l border-black/10 bg-white",
            generatedFiles.length === 0
              ? "hidden md:flex md:w-[280px] md:shrink-0"
              : "absolute inset-y-0 right-0 md:static md:w-[280px] md:shrink-0",
          )}
        >
          <div className="flex items-center justify-between px-4 py-3">
            <h4 className="text-sm font-semibold">{GENERATED_HISTORY_TITLE}</h4>
          </div>
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-3">
            {deleteError ? (
              <p className="px-1 pb-1 text-[11px] text-destructive">
                {deleteError}
              </p>
            ) : null}
            {pinError ? (
              <p className="px-1 pb-1 text-[11px] text-destructive">{pinError}</p>
            ) : null}
            {generatedFiles.length === 0 ? (
              <p className="rounded-lg border border-dashed px-3 py-4 text-xs text-muted-foreground">
                No generated file yet.
              </p>
            ) : (
              pagedGeneratedFiles.map((item, index) => {
                const campaignName = formatIranCampaignName(item.createdAt);
                const calendarFile = item.html.includes('data-content-calendar="1"');
                const title = calendarFile
                  ? "تقویم محتوایی"
                  : /campaign/i.test(`${agent.key} ${vipSkillKey ?? ""}`)
                    ? "Campaign"
                    : sectionDocumentTitle(`${agent.key} ${vipSkillKey ?? ""}`);
                const openFile = () =>
                  openLightboxForMedia(
                    pagedGeneratedFiles.map((entry) => ({
                      type: "file" as const,
                      url: "",
                      html: entry.html,
                      title: entry.html.includes('data-content-calendar="1"')
                        ? "تقویم محتوایی"
                        : /campaign/i.test(`${agent.key} ${vipSkillKey ?? ""}`)
                          ? "Campaign"
                          : sectionDocumentTitle(`${agent.key} ${vipSkillKey ?? ""}`),
                      createdAt: entry.createdAt,
                    })),
                    index,
                  );
                return (
                  <div
                    key={item.id}
                    className="relative overflow-hidden rounded-2xl border border-[rgba(0,31,189,0.14)] bg-[rgba(0,31,189,0.08)]"
                  >
                    <button
                      type="button"
                      className="flex min-h-32 w-full flex-col items-center justify-center gap-1.5 px-16 py-5 text-center"
                      aria-label="Preview file"
                      onClick={openFile}
                    >
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[rgba(0,31,189,0.12)] bg-white/80 text-[#001fbd]">
                        <FileTextIcon className="size-5" />
                      </span>
                      <span className="block max-w-full truncate text-sm font-semibold text-[#0d1b3d]">
                        {title}
                      </span>
                      <span className="block max-w-full truncate text-[11px] text-[#4a5b82]">
                        {campaignName}
                      </span>
                    </button>
                    <MediaEditButton
                      active={false}
                      label="Edit file"
                      onEdit={() =>
                        editMessageIntoComposer(plainDocumentText(item.html))
                      }
                    />
                    {item.path ? (
                      <MediaPinButton
                        className="left-9"
                        label={item.pinned ? "Unpin file" : "Pin file"}
                        pinned={item.pinned}
                        pinning={pinningMediaPath === item.path}
                        onPin={() => void toggleMediaPin(item.path, item.pinned)}
                      />
                    ) : null}
                    <FileDownloadButton
                      overlay
                      html={item.html}
                      name={campaignDownloadFileName(item.createdAt, item.html)}
                    />
                    {item.path ? (
                      <MediaDeleteButton
                        deleting={deletingMediaPath === item.path}
                        label="Delete file"
                        onDelete={() =>
                          requestDeleteMedia(item.path, "file", {
                            id: item.id,
                            paths: [item.path],
                          })
                        }
                      />
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
          <HistoryPager
            page={safeFilePage}
            pageCount={filePageCount}
            onPage={setFileHistoryPage}
          />
        </aside>
      ) : null}

      {showPublicationRail ? (
        <aside
          className={cn(
            "z-20 flex h-full min-h-0 w-[min(17.5rem,calc(100vw-1.5rem))] flex-col overflow-hidden border-l border-black/10 bg-white",
            generatedPublications.length === 0
              ? "hidden md:flex md:w-[280px] md:shrink-0"
              : "absolute inset-y-0 right-0 md:static md:w-[280px] md:shrink-0",
          )}
        >
          <div className="flex items-center justify-between px-4 py-3">
            <h4 className="text-sm font-semibold">{GENERATED_HISTORY_TITLE}</h4>
          </div>
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-3">
            {deleteError ? (
              <p className="px-1 pb-1 text-[11px] text-destructive">
                {deleteError}
              </p>
            ) : null}
            {pinError ? (
              <p className="px-1 pb-1 text-[11px] text-destructive">{pinError}</p>
            ) : null}
            {generatedPublications.length === 0 ? (
              <p className="rounded-lg border border-dashed px-3 py-4 text-xs text-muted-foreground">
                No generated publication yet.
              </p>
            ) : (
              pagedGeneratedPublications.map((item, index) => {
                const pinPath = item.imagePath || item.files[0]?.path || "";
                const deletePaths = [
                  item.imagePath,
                  ...item.files.map((file) => file.path),
                ].filter(Boolean);
                return (
                  <div
                    key={item.id}
                    className={cn(
                      "relative overflow-hidden rounded-lg border bg-background",
                      item.imagePath &&
                        editImagePath === item.imagePath &&
                        "ring-2 ring-neutral-950",
                    )}
                    style={{ borderColor: "var(--bv-line)" }}
                  >
                    {item.url ? (
                      <button
                        type="button"
                        className="flex w-full flex-col items-center text-left"
                        aria-label="Preview publication"
                        onClick={() =>
                          openLightboxForMedia(
                            pagedGeneratedPublications.flatMap((entry) =>
                              entry.url
                                ? [
                                    {
                                      type: "publication" as const,
                                      url: entry.url,
                                    },
                                  ]
                                : [],
                            ),
                            pagedGeneratedPublications
                              .slice(0, index)
                              .filter((entry) => entry.url).length,
                          )
                        }
                      >
                        <HistoryMediaPreview
                          alt="Publication"
                          kind="image"
                          src={
                            item.imagePath
                              ? signedMediaByPath[
                                  agentImageThumbnailPath(item.imagePath) ?? ""
                                ]
                              : undefined
                          }
                        />
                        <div className="flex w-full items-center justify-between px-2 py-1.5 text-[11px]">
                          <span className="inline-flex items-center gap-1 text-muted-foreground">
                            <ImageIcon className="size-3" />
                            Publication
                          </span>
                          <span className="text-muted-foreground">
                            {item.createdAt ? formatTime(item.createdAt) : "now"}
                          </span>
                        </div>
                      </button>
                    ) : (
                      <div className="px-2 py-1.5 text-[11px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <FileTextIcon className="size-3" />
                          Publication
                        </span>
                        <span className="float-right">
                          {item.createdAt ? formatTime(item.createdAt) : "now"}
                        </span>
                      </div>
                    )}
                    {item.imagePath ? (
                      <MediaEditButton
                        active={editImagePath === item.imagePath}
                        label={
                          editImagePath === item.imagePath
                            ? "Stop editing this image"
                            : "Edit image"
                        }
                        onEdit={() => selectImageForEdit(item.imagePath)}
                      />
                    ) : null}
                    {pinPath ? (
                      <MediaPinButton
                        className={item.imagePath ? "left-9" : "left-1.5"}
                        label={
                          item.pinned ? "Unpin publication" : "Pin publication"
                        }
                        pinned={item.pinned}
                        pinning={pinningMediaPath === pinPath}
                        onPin={() => void toggleMediaPin(pinPath, item.pinned)}
                      />
                    ) : null}
                    {item.url ? (
                      <MediaDownloadButton
                        label="Download image"
                        name={mediaDownloadName(item.imagePath || item.url, "image")}
                        url={item.url}
                      />
                    ) : null}
                    {deletePaths.length > 0 ? (
                      <MediaDeleteButton
                        deleting={deletingMediaPath === (item.imagePath || pinPath)}
                        label="Delete publication"
                        onDelete={() =>
                          requestDeleteMedia(item.imagePath || pinPath, "publication", {
                            id: item.id,
                            paths: deletePaths,
                          })
                        }
                      />
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
          <HistoryPager
            page={safePublicationPage}
            pageCount={publicationPageCount}
            onPage={setPublicationHistoryPage}
          />
        </aside>
      ) : null}

      <ConfirmDialog
        open={Boolean(mediaToDelete)}
        onOpenChange={(open) => {
          if (!open && !deletingMediaPath) setMediaToDelete(null);
        }}
        title={
          mediaToDelete?.type === "video"
            ? "Delete this video?"
            : mediaToDelete?.type === "file"
              ? "Delete this file?"
              : mediaToDelete?.type === "publication"
                ? "Delete this publication?"
                : "Delete this image?"
        }
        description="This file will be removed from storage and from generated history."
        errorMessage={deleteError}
        isPending={Boolean(deletingMediaPath)}
        onConfirm={() => void confirmDeleteMedia()}
        confirmLabel="Delete"
        pendingLabel="Deleting"
      />
      <MediaLightbox
        index={lightboxIndex}
        items={lightboxItems}
        onIndexChange={setLightboxIndex}
        onOpenChange={setLightboxOpen}
        open={lightboxOpen}
      />
    </div>
  );
}

// Backward-compat re-export for any other importers.
export { AgentChatPanel as AgentRunPanel };

function HistoryPager({
  page,
  pageCount,
  pending = false,
  onPage,
}: {
  page: number;
  pageCount: number;
  pending?: boolean;
  onPage: (page: number) => void;
}) {
  if (pageCount <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-2 border-t border-black/10 px-3 py-2 text-[11px]">
      <button
        type="button"
        className="rounded-md px-2 py-1 font-medium disabled:opacity-40"
        aria-label="Previous page"
        disabled={page <= 1 || pending}
        onClick={() => onPage(page - 1)}
      >
        <ChevronLeftIcon className="size-3.5" />
      </button>
      <span className="text-muted-foreground">
        {page} / {pageCount}
      </span>
      <button
        type="button"
        className="rounded-md px-2 py-1 font-medium disabled:opacity-40"
        aria-label="Next page"
        disabled={page >= pageCount || pending}
        onClick={() => onPage(page + 1)}
      >
        <ChevronRightIcon className="size-3.5" />
      </button>
    </div>
  );
}

function MediaEditButton({
  label,
  active,
  onEdit,
}: {
  label: string;
  active: boolean;
  onEdit: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      className="absolute left-1.5 top-1.5 z-10 inline-flex size-6 items-center justify-center rounded-full shadow-sm"
      style={{
        background: active ? "rgba(255, 255, 255, 0.92)" : "rgba(15, 15, 18, 0.72)",
        color: active ? "#0a0a0a" : "#ffffff",
      }}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onEdit();
      }}
    >
      <PencilIcon className="size-3" />
    </button>
  );
}

function MediaPinButton({
  className,
  label,
  pinned,
  pinning,
  onPin,
}: {
  className?: string;
  label: string;
  pinned: boolean;
  pinning: boolean;
  onPin: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pinned}
      disabled={pinning}
      className={cn(
        "absolute top-1.5 z-10 inline-flex size-6 items-center justify-center rounded-full shadow-sm disabled:opacity-60",
        className,
      )}
      style={{
        background: pinned ? "rgba(255, 255, 255, 0.92)" : "rgba(15, 15, 18, 0.72)",
        color: pinned ? "#0a0a0a" : "#ffffff",
      }}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onPin();
      }}
    >
      {pinning ? (
        <InlineLoader label="Pinning" size={12} />
      ) : (
        <PinIcon className={cn("size-3", pinned && "fill-current")} />
      )}
    </button>
  );
}

function mediaDownloadName(source: string, type: "image" | "video") {
  const leaf = source.split("?")[0]?.split("/").pop() ?? "";
  let decoded = leaf;
  try {
    decoded = decodeURIComponent(leaf);
  } catch {
    decoded = leaf;
  }
  if (/\.[a-z0-9]{2,5}$/i.test(decoded)) return decoded;
  return type === "video" ? "video.mp4" : "image.jpg";
}

function triggerBrowserDownload(objectUrl: string, filename: string) {
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

async function downloadGeneratedMedia(url: string, filename: string) {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error("download failed");
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    triggerBrowserDownload(objectUrl, filename);
    URL.revokeObjectURL(objectUrl);
  } catch {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = "noreferrer";
    anchor.target = "_blank";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }
}

function downloadHtmlDocument(html: string, filename: string) {
  const blob = new Blob([campaignDocumentDisplayHtml(html)], {
    type: "text/html;charset=utf-8",
  });
  const objectUrl = URL.createObjectURL(blob);
  triggerBrowserDownload(objectUrl, filename);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

function MediaDownloadButton({
  className,
  label,
  name,
  url,
}: {
  className?: string;
  label: string;
  name: string;
  url: string;
}) {
  const [downloading, setDownloading] = useState(false);

  return (
    <button
      type="button"
      aria-label={label}
      disabled={downloading}
      className={cn(
        "absolute top-1.5 right-9 z-10 inline-flex size-6 items-center justify-center rounded-full text-white shadow-sm disabled:opacity-60",
        className,
      )}
      style={{ background: "rgba(15, 15, 18, 0.72)" }}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        setDownloading(true);
        void downloadGeneratedMedia(url, name).finally(() => setDownloading(false));
      }}
    >
      {downloading ? (
        <InlineLoader label="Downloading" size={12} />
      ) : (
        <DownloadIcon className="size-3" />
      )}
    </button>
  );
}

function MediaDeleteButton({
  label,
  deleting,
  onDelete,
}: {
  label: string;
  deleting: boolean;
  onDelete: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={deleting}
      className="absolute right-1.5 top-1.5 z-10 inline-flex size-6 items-center justify-center rounded-full text-white shadow-sm disabled:opacity-60"
      style={{ background: "rgba(15, 15, 18, 0.72)" }}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onDelete();
      }}
    >
      {deleting ? (
        <InlineLoader label="Deleting" size={12} />
      ) : (
        <Trash2Icon className="size-3" />
      )}
    </button>
  );
}

function SuggestionChoices({
  answer,
  onPick,
}: {
  answer: string;
  onPick?: (option: string) => void;
}) {
  const approvalOptions = scenarioApprovalOptions(answer);
  const approvalMode = approvalOptions.length > 0;
  const options = approvalMode
    ? approvalOptions
    : extractChatSuggestions(answer).flatMap((group) => group.options);
  const singleSelect =
    approvalMode || choiceSelectionMode(answer, options) === "single";
  const [selected, setSelected] = useState<string[]>([]);
  const [customText, setCustomText] = useState("");
  if (!chatItemSuggestionsEnabled() || !onPick || options.length < 2) return null;
  const persian = isRtlText(presentUserQuestion(answer) || answer);
  const typed = customText.trim();
  const joiner = persian ? "، " : ", ";

  function choose(option: string) {
    if (singleSelect) {
      // One-tap send for audience / format / time so the "..." field is not required.
      setSelected([option]);
      setCustomText("");
      onPick?.(option);
      return;
    }
    setSelected((current) =>
      current.includes(option)
        ? current.filter((item) => item !== option)
        : [...current, option],
    );
  }

  function send() {
    const value = resolveSuggestionReply(selected, typed, options, joiner);
    if (!value) return;
    setSelected([]);
    setCustomText("");
    onPick?.(value);
  }

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {options.map((option) => {
          const active = selected.includes(option);
          return (
            <button
              key={option}
              aria-pressed={active}
              className={cn(
                "rounded border border-black/10 px-4 py-2 text-sm font-medium tracking-wide shadow-[0_1px_2px_rgba(0,0,0,0.14),0_1px_3px_1px_rgba(0,0,0,0.08)] transition hover:shadow-[0_2px_4px_rgba(0,0,0,0.16),0_4px_8px_1px_rgba(0,0,0,0.12)] active:shadow-[0_1px_2px_rgba(0,0,0,0.2)]",
                active
                  ? "bg-neutral-950 text-white"
                  : "bg-white text-neutral-950 hover:bg-neutral-50",
              )}
              onClick={() => choose(option)}
              type="button"
            >
              {option}
            </button>
          );
        })}
        {approvalMode ? null : (
          <input
            aria-label={persian ? "یا خودتان بنویسید" : "Or type your own"}
            className="min-w-28 max-w-[12rem] flex-1 rounded border border-black/10 bg-white px-3 py-2 text-sm text-neutral-950 shadow-[0_1px_2px_rgba(0,0,0,0.14)] outline-none focus:border-neutral-950"
            dir={persian ? "rtl" : "ltr"}
            onChange={(event) => {
              setCustomText(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                send();
              }
            }}
            placeholder={persian ? "یا بنویسید…" : "Or type…"}
            value={customText}
          />
        )}
      </div>
      {singleSelect && !typed ? null : (
        <button
          className="rounded border border-black/10 bg-blue-700 px-4 py-2 text-sm font-medium tracking-wide text-white shadow-[0_1px_2px_rgba(0,0,0,0.14),0_1px_3px_1px_rgba(0,0,0,0.08)] transition hover:bg-blue-800 hover:shadow-[0_2px_4px_rgba(0,0,0,0.16),0_4px_8px_1px_rgba(0,0,0,0.12)] active:shadow-[0_1px_2px_rgba(0,0,0,0.2)] disabled:cursor-not-allowed disabled:opacity-40"
          disabled={selected.length === 0 && typed.length === 0}
          onClick={send}
          type="button"
        >
          {persian ? "ارسال" : "Send"}
        </button>
      )}
    </div>
  );
}

function CopyIconButton({
  text,
  alwaysVisible = false,
}: {
  text: string;
  alwaysVisible?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard denied */
    }
  }

  return (
    <button
      aria-label="Copy message"
      className={cn(
        "flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-muted-foreground/50 transition hover:bg-muted hover:text-muted-foreground",
        alwaysVisible
          ? "opacity-100 text-muted-foreground"
          : "mt-1 opacity-0 group-hover/msg:opacity-100",
      )}
      onClick={() => void handleCopy()}
      type="button"
    >
      {copied ? (
        <CheckIcon className="size-3 text-green-500" />
      ) : (
        <ClipboardIcon className="size-3" />
      )}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function EditMessageButton({
  text,
  onEdit,
}: {
  text: string;
  onEdit?: (text: string) => void;
}) {
  if (!onEdit || !text.trim()) return null;
  return (
    <button
      aria-label="Edit message"
      className="mt-1 flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-muted-foreground/50 opacity-0 transition hover:bg-muted hover:text-muted-foreground group-hover/msg:opacity-100"
      onClick={() => onEdit(text)}
      type="button"
    >
      <PencilIcon className="size-3" />
      Edit
    </button>
  );
}

function turnAttachmentImages(
  previews: Record<string, string[]>,
  startedAt?: string | null,
  stored?: string[],
) {
  if (stored && stored.length > 0) return stored;
  if (!startedAt) return undefined;
  const session = previews[startedAt];
  return session && session.length > 0 ? session : undefined;
}

function filesFromPreviewUrls(urls: string[]) {
  return urls.slice(0, 2).flatMap((url, index) => {
    const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
      url,
    );
    if (!match) return [];
    const mediaType = match[1];
    const extension =
      mediaType === "image/png" ? "png" : mediaType === "image/webp" ? "webp" : "jpg";
    return [
      {
        name: `attachment-${index + 1}.${extension}`,
        mediaType,
        base64: match[2],
        url,
      },
    ];
  });
}

function withSourceImage(
  images: string[] | undefined,
  path: string | null | undefined,
  signed: Record<string, string>,
) {
  const url = path ? signed[path] : "";
  if (!url) return images;
  if (images?.includes(url)) return images;
  return [url, ...(images ?? [])];
}

function ConversationTurn({
  prompt,
  userImages,
  answer,
  sources,
  createdAt,
  images,
  videos,
  fileHtml,
  pending = false,
  pendingLabel = "Generating",
  skillLines = [],
  deletingMediaPath,
  onDeleteMedia,
  onOpenLightbox,
  onSelectForEdit,
  selectedEditPath = null,
  onPickSuggestion,
  onEditMessage,
}: {
  prompt: string;
  userImages?: string[];
  answer: string;
  model: string | null;
  sources: { fileName: string; score: number | null }[];
  createdAt: string | null;
  images?: GeneratedMediaItem[];
  videos?: GeneratedMediaItem[];
  fileHtml?: string;
  emphasizeLatest?: boolean;
  pending?: boolean;
  pendingLabel?: string;
  skillLines?: readonly string[];
  deletingMediaPath?: string | null;
  onDeleteMedia?: (path: string, type: "image" | "video") => void;
  onOpenLightbox?: (items: LightboxMediaItem[], index: number) => void;
  onSelectForEdit?: (path: string) => void;
  selectedEditPath?: string | null;
  onPickSuggestion?: (option: string) => void;
  onEditMessage?: (text: string) => void;
}) {
  const mediaItems = [...(images ?? []), ...(videos ?? [])];
  const shownAnswer = answer ? visibleAgentAnswer(answer) : "";
  const shownPrompt = prompt ? visibleChatPrompt(prompt) : "";
  const attachmentImages = (userImages ?? []).filter((src) => src.trim());
  const promptRtl = shownPrompt ? isRtlText(shownPrompt) : false;
  const answerRtl = shownAnswer ? isRtlText(shownAnswer) : false;
  const hasFile = Boolean(fileHtml?.trim());
  const fileBodyInChat =
    hasFile && /<!doctype html|<html[\s>]/i.test(shownAnswer);
  const showAssistant =
    pending || Boolean(shownAnswer) || mediaItems.length > 0 || hasFile;
  const editableImage =
    mediaItems.find((item) => item.type === "image") ?? null;
  const thoughts = liveThoughts({
    label: mediaItems.length > 0 ? "Opening" : pendingLabel || "Reading",
    prompt: shownPrompt,
    skillLines,
  });
  const lightboxItems = mediaItems.map((entry) => ({
    type: entry.type,
    url: entry.url,
    prompt: entry.prompt,
  }));

  return (
    <div className="flex w-full flex-col gap-8">
      {shownPrompt || attachmentImages.length > 0 ? (
        <article className="group/msg flex w-full flex-col items-end">
          <div
            className="max-w-[min(42rem,100%)] rounded-2xl bg-[#F0F0F0] px-4 py-3 text-[15px] leading-relaxed text-foreground"
            dir={promptRtl ? "rtl" : "ltr"}
          >
            {attachmentImages.length > 0 ? (
              <div className={shownPrompt ? "mb-2 flex flex-col gap-2" : "flex flex-col gap-2"}>
                {attachmentImages.map((src, index) => (
                  <img
                    alt="Attached reference"
                    className="max-h-56 w-full rounded-xl object-contain"
                    key={`${index}-${src.slice(0, 32)}`}
                    src={src}
                  />
                ))}
              </div>
            ) : null}
            {shownPrompt ? (
              <p className="whitespace-pre-wrap text-justify">{shownPrompt}</p>
            ) : null}
          </div>
          <div className="mt-0.5 flex w-full items-center justify-end gap-1">
            <EditMessageButton text={shownPrompt} onEdit={onEditMessage} />
            <CopyIconButton text={shownPrompt} />
          </div>
        </article>
      ) : null}

      {showAssistant ? (
        <article className="group/msg flex w-full flex-col items-start">
          <div
            className="w-full max-w-[min(42rem,100%)] space-y-3 text-[15px] leading-relaxed text-foreground"
            dir={answerRtl ? "rtl" : "ltr"}
          >
            {pending ? <ThoughtProcess lines={thoughts} /> : null}
            {mediaItems.length > 0 ? (
                  <div className="flex flex-col gap-4">
                    {mediaItems.map((item, index) => (
                      <div
                        key={`${item.type}-${item.path}`}
                        className={cn(
                          "relative overflow-hidden rounded-xl border border-border",
                          item.type === "image" &&
                            selectedEditPath === item.path &&
                            "ring-2 ring-neutral-950",
                        )}
                      >
                        {item.type === "image" ? (
                          <SizedImage
                            alt={`Generated image ${index + 1}`}
                            className="h-auto w-full rounded-xl bg-muted"
                            onClick={() => onOpenLightbox?.(lightboxItems, index)}
                            src={item.url}
                          />
                        ) : (
                          <button
                            type="button"
                            aria-label="Preview video"
                            onClick={() => onOpenLightbox?.(lightboxItems, index)}
                            className="w-full cursor-pointer text-left"
                          >
                            <video
                              className="w-full rounded-xl bg-muted"
                              preload="metadata"
                              src={item.url}
                            />
                          </button>
                        )}
                        {item.type === "image" && onSelectForEdit ? (
                          <MediaEditButton
                            active={selectedEditPath === item.path}
                            label={
                              selectedEditPath === item.path
                                ? "Stop editing this image"
                                : "Edit image"
                            }
                            onEdit={() => onSelectForEdit(item.path)}
                          />
                        ) : null}
                        <MediaDownloadButton
                          label={
                            item.type === "image"
                              ? "Download image"
                              : "Download video"
                          }
                          name={mediaDownloadName(item.path, item.type)}
                          url={item.url}
                        />
                        <MediaDeleteButton
                          deleting={deletingMediaPath === item.path}
                          label={
                            item.type === "image"
                              ? "Delete image"
                              : "Delete video"
                          }
                          onDelete={() => onDeleteMedia?.(item.path, item.type)}
                        />
                      </div>
                    ))}
                  </div>
                ) : null}
                {shownAnswer && !fileBodyInChat ? (
                  <MarkdownContent
                    className={
                      answerRtl
                        ? "max-w-none text-right text-[15px] [&_li]:text-right [&_ol]:[direction:rtl] [&_p]:text-right [&_ul]:[direction:rtl] [&_li]:[direction:rtl]"
                        : "max-w-none text-[15px] [&_li]:text-justify [&_p]:text-justify"
                    }
                    markdown={shownAnswer}
                  />
                ) : null}
                {hasFile && fileHtml ? (
                  <button
                    type="button"
                    aria-label="Open file"
                    className="flex w-full items-center gap-3 rounded-2xl border border-[rgba(0,31,189,0.14)] bg-[rgba(0,31,189,0.06)] px-3 py-2 text-left"
                    onClick={() =>
                      onOpenLightbox?.(
                        [
                          {
                            type: "file",
                            url: "",
                            html: fileHtml,
                            title: downloadCardTitle(fileHtml),
                            createdAt,
                          },
                        ],
                        0,
                      )
                    }
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[rgba(0,31,189,0.12)] bg-white/80 text-[#001fbd]">
                      <FileTextIcon className="size-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-[#0d1b3d]">
                        {downloadCardTitle(fileHtml)}
                      </span>
                      <span className="block truncate text-[11px] text-[#4a5b82]">
                        {formatIranCampaignName(createdAt)}
                      </span>
                    </span>
                  </button>
                ) : null}
                {answer && mediaItems.length === 0 ? (
                  <SuggestionChoices
                    key={answer}
                    answer={answer}
                    onPick={onPickSuggestion}
                  />
                ) : null}
          </div>
          {!pending &&
          (editableImage || shownAnswer || answer) ? (
            <div className="mt-0.5 flex w-full items-center justify-start gap-1">
              {editableImage && onSelectForEdit ? (
                <button
                  aria-label={
                    selectedEditPath === editableImage.path
                      ? "Stop editing this image"
                      : "Edit image"
                  }
                  aria-pressed={selectedEditPath === editableImage.path}
                  className="mt-1 flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-muted-foreground/50 opacity-0 transition hover:bg-muted hover:text-muted-foreground group-hover/msg:opacity-100"
                  onClick={() => onSelectForEdit(editableImage.path)}
                  type="button"
                >
                  <PencilIcon className="size-3" />
                  Edit
                </button>
              ) : (
                <EditMessageButton
                  text={shownAnswer || answer}
                  onEdit={onEditMessage}
                />
              )}
              {shownAnswer || answer ? (
                <CopyIconButton text={shownAnswer || answer} />
              ) : null}
            </div>
          ) : null}
        </article>
      ) : null}
    </div>
  );
}

function PublicationFrame({
  imageUrl,
  large = false,
}: {
  imageUrl: string;
  large?: boolean;
}) {
  return (
    <div className={cn("relative bg-black", large ? "min-h-[70vh]" : "h-36")}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        alt="Publication"
        src={imageUrl}
        className={cn(
          "w-full",
          large
            ? "max-h-[80vh] object-contain object-center"
            : "h-auto object-contain",
        )}
      />
    </div>
  );
}

function plainDocumentText(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 4000);
}

function FileDownloadButton({
  className,
  html,
  name,
  overlay = false,
}: {
  className?: string;
  html: string;
  name: string;
  overlay?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label="Download file"
      className={cn(
        overlay
          ? "absolute top-1.5 right-9 z-10 inline-flex size-6 items-center justify-center rounded-full text-white shadow-sm"
          : "absolute top-2 left-2 z-10 inline-flex size-8 items-center justify-center rounded-full border border-black/10 bg-white text-neutral-800 shadow-sm transition hover:bg-neutral-50",
        className,
      )}
      style={overlay ? { background: "rgba(15, 15, 18, 0.72)" } : undefined}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        downloadHtmlDocument(html, name);
      }}
    >
      <DownloadIcon className="size-3.5" />
    </button>
  );
}

function HistoryMediaSkeleton({ count }: { count: number }) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading generated history"
      className="space-y-2"
      role="status"
    >
      {Array.from({ length: count }, (_, index) => (
        <div
          className="overflow-hidden rounded-lg border bg-background"
          key={index}
          style={{ borderColor: "var(--bv-line)" }}
        >
          <Skeleton className="h-24 w-full rounded-none" />
          <div className="flex items-center justify-between px-2 py-1.5">
            <Skeleton className="h-3 w-12" />
            <Skeleton className="h-3 w-10" />
          </div>
        </div>
      ))}
    </div>
  );
}

function HistoryMediaPreview({
  alt,
  kind,
  src,
}: {
  alt: string;
  kind: "image" | "video";
  src?: string;
}) {
  if (!src) {
    return (
      <span className="flex h-24 w-full items-center justify-center bg-muted text-muted-foreground">
        {kind === "image" ? (
          <ImageIcon className="size-4" />
        ) : (
          <VideoIcon className="size-4" />
        )}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt={alt}
      className="h-auto max-h-[calc((100dvh-18rem)/5)] w-auto max-w-full bg-muted object-contain"
      decoding="async"
      loading="lazy"
      src={src}
    />
  );
}

function MediaLightbox({
  open,
  onOpenChange,
  items,
  index,
  onIndexChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: LightboxMediaItem[];
  index: number;
  onIndexChange: (next: number) => void;
}) {
  if (!open || items.length === 0) return null;
  const clamped = Math.max(0, Math.min(index, items.length - 1));
  const current = items[clamped];
  const hasPrev = clamped > 0;
  const hasNext = clamped < items.length - 1;
  const reviewPrompt = current.prompt?.trim() || "";
  const isFile = current.type === "file";
  const fileTitle =
    current.title?.trim() || formatIranCampaignName(current.createdAt);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "max-w-6xl p-2 sm:p-4",
          isFile && "!border-black/10 !bg-white shadow-lg",
        )}
        style={
          isFile
            ? {
                background: "#ffffff",
                backgroundColor: "#ffffff",
              }
            : undefined
        }
      >
        <DialogTitle className="sr-only">
          {isFile
            ? fileTitle
            : current.type === "publication"
              ? "Generated publication preview"
              : "Generated media preview"}
        </DialogTitle>
        <div className="grid gap-3">
          <div
            className={cn(
              "relative min-w-0",
              isFile && "overflow-hidden rounded-2xl border border-black/10 !bg-white",
            )}
            style={
              isFile
                ? {
                    background: "#ffffff",
                    backgroundColor: "#ffffff",
                  }
                : undefined
            }
          >
            {isFile && current.html ? (
              <iframe
                title={fileTitle}
                sandbox=""
                srcDoc={campaignDocumentDisplayHtml(current.html)}
                className="h-[80vh] w-full rounded-2xl border-0 !bg-white"
                style={{
                  background: "#ffffff",
                  backgroundColor: "#ffffff",
                }}
              />
            ) : current.type === "publication" ? (
              <PublicationFrame imageUrl={current.url} large />
            ) : current.type === "image" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                alt="Generated media"
                src={current.url}
                className="max-h-[80vh] w-full rounded-lg object-contain"
              />
            ) : (
              <video
                className="max-h-[80vh] w-full rounded-lg"
                controls
                autoPlay
                src={current.url}
              />
            )}
            <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center">
              <span
                className={cn(
                  "rounded-full px-3 py-1 text-xs",
                  isFile
                    ? "border border-black/10 bg-white text-neutral-700"
                    : "bg-black/60 text-white",
                )}
              >
                {clamped + 1} / {items.length}
              </span>
            </div>
            {isFile && current.html ? (
              <FileDownloadButton
                html={current.html}
                name={campaignDownloadFileName(current.createdAt, current.html)}
              />
            ) : null}
            {current.type === "image" || current.type === "video" ? (
              <MediaDownloadButton
                className="top-2 left-2 right-auto"
                label={
                  current.type === "image" ? "Download image" : "Download video"
                }
                name={mediaDownloadName(current.url, current.type)}
                url={current.url}
              />
            ) : null}
            {hasPrev ? (
              <Button
                type="button"
                size="icon"
                variant="secondary"
                className="absolute left-2 top-1/2 -translate-y-1/2"
                onClick={() => onIndexChange(clamped - 1)}
              >
                <ChevronLeftIcon className="size-4" />
              </Button>
            ) : null}
            {hasNext ? (
              <Button
                type="button"
                size="icon"
                variant="secondary"
                className="absolute right-2 top-1/2 -translate-y-1/2"
                onClick={() => onIndexChange(clamped + 1)}
              >
                <ChevronRightIcon className="size-4" />
              </Button>
            ) : null}
          </div>
          {reviewPrompt ? (
            <details className="rounded-lg border border-black/10 bg-[#FAFAFA]">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 [&::-webkit-details-marker]:hidden">
                <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Generation prompt
                </span>
                <span
                  onClick={(event) => event.stopPropagation()}
                  onKeyDown={(event) => event.stopPropagation()}
                >
                  <CopyIconButton alwaysVisible text={reviewPrompt} />
                </span>
              </summary>
              <div className="max-h-[min(40vh,20rem)] overflow-y-auto px-3 pb-3">
                <p
                  className="whitespace-pre-wrap text-xs leading-relaxed text-foreground/80"
                  dir={isRtlText(reviewPrompt) ? "rtl" : "ltr"}
                >
                  {reviewPrompt}
                </p>
              </div>
            </details>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ModelPill({
  icon: Icon,
  value,
  onChange,
  options,
  ariaLabel,
}: {
  icon: React.ComponentType<{ className?: string }>;
  value: string;
  onChange: (value: string) => void;
  options: { id: string; label: string; disabled?: boolean }[];
  ariaLabel: string;
}) {
  return (
    <label className="flex h-[30px] cursor-pointer items-center gap-1 rounded-[60px] bg-[#F5F5F5] px-2 text-xs font-medium leading-none text-[#0A0A0A]">
      <Icon className="size-3.5 opacity-70" />
      <select
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="cursor-pointer border-0 bg-transparent pr-1 text-xs font-medium text-[#0A0A0A] focus:outline-none"
      >
        {options.map((o) => (
          <option key={o.id} value={o.id} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
