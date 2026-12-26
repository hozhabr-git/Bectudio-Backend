"use client";

import { DownloadIcon, PaperclipIcon, PlusIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import type { CatalogAgentKey } from "@/features/agents/catalog/types";
import {
  skillDisplayName,
  skillPathForName,
  studioKindForSkill,
} from "@/features/development/access";
import {
  loadDevelopmentPackageAction,
  sendDevelopmentTryAction,
} from "@/features/development/actions";
import {
  composePluginTalkDocument,
  composeTrySkillDocument,
  isDocumentReply,
} from "@/features/development/try-skill";
import { readPluginZip } from "@/features/plugin-maker/zip-package";
import { isRtlText, type PluginMakerProjectSummary } from "@/features/plugin-maker/schema";
import { DomainError } from "@/lib/errors";
import { readLocalJson, writeLocalJson } from "@/lib/local-chats";
import {
  DEFAULT_IMAGE_ASPECT_RATIO,
  IMAGE_ASPECT_RATIOS,
  type ImageAspectRatioId,
  type ImageModelId,
  type TextModelId,
  type VideoModelId,
  type VideoQualityId,
} from "@/lib/openrouter/models";

type OutputMode = "talk" | "picture" | "video";
type PackageFile = { path: string; content: string };
type LoadedPackage = { title: string; files: PackageFile[] };
type ListedSkill = {
  path: string;
  name: string;
  label: string;
  runtime: CatalogAgentKey | null;
};
type TryTurn = {
  role: "user" | "assistant";
  content: string;
  images?: string[];
  video?: string | null;
};
type TryChat = {
  id: string;
  title: string;
  messages: TryTurn[];
  skillPath: string;
  mode: OutputMode;
  packageTitle: string;
  files: PackageFile[];
};

const TRY_CHAT_KEY = "development-try-chats";

function tryChatStorageKey(accountId: string) {
  return accountId ? `${TRY_CHAT_KEY}:${accountId}` : TRY_CHAT_KEY;
}

function claimLegacyTryChats(chatKey: string) {
  if (typeof window === "undefined" || chatKey === TRY_CHAT_KEY) return;
  if (window.localStorage.getItem(chatKey)) return;
  const legacy = window.localStorage.getItem(TRY_CHAT_KEY);
  if (!legacy) return;
  try {
    window.localStorage.setItem(chatKey, legacy);
  } catch {
    /* ignore quota */
  }
}

function createChat(skillPath = "", mode: OutputMode = "talk", id = ""): TryChat {
  return {
    id: id || crypto.randomUUID(),
    title: "New chat",
    messages: [],
    skillPath,
    mode,
    packageTitle: "",
    files: [],
  };
}

function asTryChat(value: unknown): TryChat | null {
  if (!value || typeof value !== "object") return null;
  const chat = value as Partial<TryChat>;
  if (typeof chat.id !== "string" || !chat.id) return null;
  const messages = Array.isArray(chat.messages)
    ? chat.messages.flatMap((message) => {
        if (!message || (message.role !== "user" && message.role !== "assistant")) return [];
        if (typeof message.content !== "string") return [];
        return [
          {
            role: message.role,
            content: message.content,
            images: Array.isArray(message.images)
              ? message.images.filter((item) => typeof item === "string" && !item.startsWith("blob:"))
              : undefined,
            video: typeof message.video === "string" ? message.video : null,
          },
        ];
      })
    : [];
  const files = Array.isArray(chat.files)
    ? chat.files.flatMap((file) => {
        if (!file || typeof file.path !== "string" || typeof file.content !== "string") return [];
        return [{ path: file.path, content: file.content }];
      })
    : [];
  if (messages.length === 0 && files.length === 0) return null;
  const mode = chat.mode === "picture" || chat.mode === "video" ? chat.mode : "talk";
  return {
    id: chat.id,
    title: typeof chat.title === "string" && chat.title.trim() ? chat.title : chatTitle(messages),
    messages,
    skillPath: typeof chat.skillPath === "string" ? chat.skillPath : "",
    mode,
    packageTitle: typeof chat.packageTitle === "string" ? chat.packageTitle : "",
    files,
  };
}

function readTryStore(chatKey = TRY_CHAT_KEY): { activeId: string; chats: TryChat[] } {
  const parsed = readLocalJson(chatKey);
  if (!parsed || typeof parsed !== "object") return { activeId: "", chats: [] };
  const store = parsed as { activeId?: unknown; chats?: unknown };
  return {
    activeId: typeof store.activeId === "string" ? store.activeId : "",
    chats: Array.isArray(store.chats)
      ? store.chats.flatMap((chat) => {
          const next = asTryChat(chat);
          return next ? [next] : [];
        })
      : [],
  };
}

function writeTryStore(store: { activeId: string; chats: TryChat[] }, chatKey = TRY_CHAT_KEY) {
  const chats = store.chats.filter((chat) => chat.messages.length > 0 || chat.files.length > 0);
  const payload = { activeId: store.activeId, chats };
  if (writeLocalJson(chatKey, payload)) return;
  writeLocalJson(chatKey, {
    activeId: store.activeId,
    chats: chats.map((chat) => ({
      ...chat,
      messages: chat.messages.map((message) => ({
        role: message.role,
        content: message.content,
      })),
    })),
  });
}

function chatTitle(messages: TryTurn[]) {
  const first = messages.find((message) => message.role === "user")?.content.trim();
  if (!first) return "New chat";
  return first.length > 42 ? `${first.slice(0, 42)}…` : first;
}

const GROUP_ORDER = ["Image", "Video", "Social", "Campaign", "Story", "Skill"];
const MODES: Array<{ id: OutputMode; label: string }> = [
  { id: "talk", label: "Talk" },
  { id: "picture", label: "Picture" },
  { id: "video", label: "Video" },
];
const VIDEO_QUALITIES: VideoQualityId[] = ["480p", "720p", "1080p"];
const FILE_TYPES: Record<string, string> = {
  "image/png": "image/png",
  "image/jpeg": "image/jpeg",
  "image/jpg": "image/jpeg",
  "image/webp": "image/webp",
  "application/pdf": "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain": "text/plain",
  "text/markdown": "text/markdown",
};

type PendingFile = {
  name: string;
  url: string;
  mediaType: string;
  base64: string;
  kind: "image" | "document";
};

function fileMediaType(file: File) {
  const typed = FILE_TYPES[file.type];
  if (typed) return typed;
  const extension = file.name.split(".").pop()?.toLowerCase();
  if (extension === "png") return "image/png";
  if (extension === "jpg" || extension === "jpeg") return "image/jpeg";
  if (extension === "webp") return "image/webp";
  if (extension === "pdf") return "application/pdf";
  if (extension === "docx") {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  if (extension === "txt") return "text/plain";
  if (extension === "md") return "text/markdown";
  return "";
}

function downloadUrl(url: string, filename: string) {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

function downloadText(text: string, filename: string) {
  const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  downloadUrl(url, filename);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function listSkills(files: PackageFile[]): ListedSkill[] {
  return files
    .filter((file) => file.path === "SKILL.md" || file.path.endsWith("/SKILL.md"))
    .map((file) => {
      const kind = studioKindForSkill(file.path, file.content.slice(0, 400));
      return {
        path: file.path,
        name: skillDisplayName(file.path, file.content),
        label: kind.label,
        runtime: kind.runtime,
      };
    })
    .sort((left, right) => left.name.localeCompare(right.name));
}

function preferredSkill(skills: ListedSkill[]) {
  return skills.find((skill) => skill.label === "Image") ?? skills[0] ?? null;
}

function defaultMode(runtime: CatalogAgentKey | null): OutputMode {
  if (runtime === "IMAGE_GENERATOR") return "picture";
  if (runtime === "VIDEO_GENERATOR") return "video";
  return "talk";
}

export function DevelopmentTryStudio({
  projects,
  textModelOptions,
  imageModelOptions,
  videoModelOptions,
  defaultTextModel,
  defaultImageModel,
  defaultImageAspectRatio,
  defaultVideoModel,
  defaultVideoQuality,
  initialProjectId = "",
  initialSkillName = "",
  accountId = "",
}: {
  projects: PluginMakerProjectSummary[];
  textModelOptions: Array<{ id: string; label: string }>;
  imageModelOptions: Array<{ id: string; label: string }>;
  videoModelOptions: Array<{ id: string; label: string }>;
  defaultTextModel?: TextModelId;
  defaultImageModel?: ImageModelId;
  defaultImageAspectRatio: string;
  defaultVideoModel?: VideoModelId;
  defaultVideoQuality: VideoQualityId;
  initialProjectId?: string;
  initialSkillName?: string;
  accountId?: string;
}) {
  const chatKey = tryChatStorageKey(accountId);
  const [savedId, setSavedId] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [session, setSession] = useState(() => {
    const chat = createChat("", "talk", "chat-1");
    return { chats: [chat], activeId: chat.id };
  });
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<PendingFile[]>([]);
  const [preview, setPreview] = useState<
    | { kind: "image" | "video"; src: string; name: string }
    | { kind: "document"; text: string; name: string }
    | null
  >(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [textModel, setTextModel] = useState(defaultTextModel ?? textModelOptions[0]?.id ?? "");
  const [imageModel, setImageModel] = useState(defaultImageModel ?? imageModelOptions[0]?.id ?? "");
  const [videoModel, setVideoModel] = useState(defaultVideoModel ?? videoModelOptions[0]?.id ?? "");
  const [imageAspectRatio, setImageAspectRatio] = useState(
    defaultImageAspectRatio || DEFAULT_IMAGE_ASPECT_RATIO,
  );
  const [videoQuality, setVideoQuality] = useState(defaultVideoQuality);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const requestedSkillName = useRef(initialSkillName);

  const activeChat =
    session.chats.find((chat) => chat.id === session.activeId) ?? session.chats[0];
  const messages = activeChat.messages;
  const skillPath = activeChat.skillPath;
  const mode = activeChat.mode;
  const loaded = activeChat.files.length
    ? { title: activeChat.packageTitle, files: activeChat.files }
    : null;
  const skills = useMemo(() => listSkills(loaded?.files ?? []), [loaded]);
  const groups = GROUP_ORDER.flatMap((label) => {
    const items = skills.filter((skill) => skill.label === label);
    return items.length > 0 ? [{ label, items }] : [];
  });
  const document = useMemo(() => {
    if (!loaded) return "";
    if (!skillPath) return composePluginTalkDocument(loaded.files, loaded.title);
    return composeTrySkillDocument(loaded.files, skillPath);
  }, [loaded, skillPath]);
  const skillFile = loaded?.files.find((file) => file.path === skillPath) ?? null;

  useEffect(() => {
    claimLegacyTryChats(chatKey);
    const stored = readTryStore(chatKey);
    if (stored.chats.length > 0) {
      const blank = createChat("", "talk", "chat-1");
      const active = stored.chats.find((chat) => chat.id === stored.activeId) ?? stored.chats[0];
      setSession({
        chats: [blank, ...stored.chats.filter((chat) => chat.id !== blank.id)],
        activeId: active?.id ?? blank.id,
      });
    }
    setHydrated(true);
    // Load chats once for this account.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatKey]);

  useEffect(() => {
    if (!hydrated) return;
    writeTryStore(session, chatKey);
  }, [chatKey, hydrated, session]);

  useEffect(() => {
    if (!hydrated || !initialProjectId) return;
    void onSaved(initialProjectId);
    // Open the package from the plugin-maker shortcut once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, initialProjectId]);

  useEffect(() => {
    if (!sending) composerRef.current?.focus();
  }, [sending, messages.length, skillPath, mode]);

  useEffect(() => {
    const node = threadRef.current;
    if (node && typeof node.scrollTo === "function") {
      node.scrollTo({ top: node.scrollHeight });
    }
  }, [messages, sending]);

  function openPackage(next: LoadedPackage) {
    const listed = listSkills(next.files);
    const wanted = requestedSkillName.current.trim();
    const wantedPath = wanted ? skillPathForName(listed, wanted) : "";
    const first =
      listed.find((skill) => skill.path === wantedPath) ?? preferredSkill(listed);
    requestedSkillName.current = "";
    const path = first?.path ?? "";
    const nextMode = defaultMode(first?.runtime ?? null);
    setSession((current) => {
      const active = current.chats.find((chat) => chat.id === current.activeId) ?? current.chats[0];
      const kept = current.chats.filter((chat) => chat.messages.length > 0 || chat.files.length > 0);
      if (active && active.messages.length === 0) {
        const updated: TryChat = {
          ...active,
          skillPath: path,
          mode: nextMode,
          packageTitle: next.title,
          files: next.files,
        };
        const others = kept.filter((chat) => chat.id !== active.id);
        return { chats: [updated, ...others], activeId: updated.id };
      }
      const chat: TryChat = {
        ...createChat(path, nextMode),
        packageTitle: next.title,
        files: next.files,
      };
      return { chats: [chat, ...kept], activeId: chat.id };
    });
    setDraft("");
    setPending([]);
    setError(listed.length === 0 ? "That package has no SKILL.md files to try." : null);
  }

  async function onSaved(projectId: string) {
    setSavedId(projectId);
    if (!projectId) return;
    setError(null);
    setReading(true);
    try {
      const result = await loadDevelopmentPackageAction(projectId);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      openPackage({ title: result.title, files: result.files });
    } finally {
      setReading(false);
    }
  }

  async function onFile(file: File | null) {
    if (!file) return;
    setError(null);
    setReading(true);
    setSavedId("");
    try {
      const zip = await readPluginZip(file);
      openPackage({
        title: zip.title,
        files: zip.files.map((item) => ({ path: item.path, content: item.content })),
      });
    } catch (caught) {
      setError(caught instanceof DomainError ? caught.message : "That plugin could not be read.");
    } finally {
      setReading(false);
    }
  }

  function writeChat(chatId: string, patch: Partial<TryChat>) {
    setSession((current) => ({
      ...current,
      chats: current.chats.map((chat) => {
        if (chat.id !== chatId) return chat;
        const next = { ...chat, ...patch };
        return {
          ...next,
          title: patch.messages ? chatTitle(patch.messages) : next.title,
        };
      }),
    }));
  }

  function onSkill(path: string) {
    const skill = skills.find((item) => item.path === path);
    writeChat(activeChat.id, {
      skillPath: path,
      mode: defaultMode(skill?.runtime ?? null),
    });
  }

  function onMode(next: OutputMode) {
    writeChat(activeChat.id, { mode: next });
  }

  function editSkill(content: string) {
    if (!skillPath) return;
    writeChat(activeChat.id, {
      files: activeChat.files.map((file) =>
        file.path === skillPath ? { ...file, content } : file,
      ),
    });
  }

  function startChat() {
    if (activeChat.messages.length === 0 && activeChat.files.length === 0) return;
    const chat: TryChat = {
      ...createChat(activeChat.skillPath, activeChat.mode),
      packageTitle: activeChat.packageTitle,
      files: activeChat.files,
    };
    setSession((current) => ({
      chats: [chat, ...current.chats],
      activeId: chat.id,
    }));
    setDraft("");
    setPending([]);
  }

  function openChat(chatId: string) {
    setSession((current) => ({ ...current, activeId: chatId }));
    setDraft("");
    setPending([]);
  }

  function attachFiles(list: FileList | null) {
    const files = [...(list ?? [])].slice(0, 4);
    if (fileRef.current) fileRef.current.value = "";
    if (files.length === 0) return;
    for (const file of files) {
      const mediaType = fileMediaType(file);
      if (!mediaType) {
        setError("Attach a PNG, JPEG, WebP, PDF, Word, or text file.");
        continue;
      }
      if (file.size > 8 * 1024 * 1024) {
        setError("Use a file under 8 MB.");
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const url = typeof reader.result === "string" ? reader.result : "";
        const base64 = url.split(",")[1] ?? "";
        if (!base64) return;
        const next: PendingFile = {
          name: file.name,
          url,
          mediaType,
          base64,
          kind: mediaType.startsWith("image/") ? "image" : "document",
        };
        setPending((current) => [...current, next].slice(0, 4));
        setError(null);
      };
      reader.readAsDataURL(file);
    }
  }

  async function send() {
    const text = draft.trim();
    const note = pending
      .map((item) => `Attached image ${item.name}. Apply the message above to that image.`)
      .join("\n");
    const content = [text, note].filter(Boolean).join("\n\n");
    if (!content || sending || !document) return;
    const chatId = activeChat.id;
    const attachments = pending.map(({ name, mediaType, base64 }) => ({
      name,
      mediaType,
      base64,
    }));
    const nextMessages = [
      ...messages,
      {
        role: "user" as const,
        content,
        images: pending.map((item) => item.url),
      },
    ];
    writeChat(chatId, { messages: nextMessages, title: chatTitle(nextMessages) });
    setDraft("");
    setPending([]);
    setError(null);
    setSending(true);
    try {
      const result = await sendDevelopmentTryAction({
        skillText: document,
        mode,
        messages: nextMessages.map((message) => ({
          role: message.role,
          content: message.content,
        })),
        attachments,
        textModel,
        imageModel,
        videoModel,
        imageAspectRatio,
        videoQuality,
        again: messages.some((message) => (message.images?.length ?? 0) > 0 || Boolean(message.video)),
      });
      if ("error" in result) {
        setError(result.error);
        return;
      }
      const noted = result.context
        ? nextMessages.map((message, index) =>
            index === nextMessages.length - 1
              ? { ...message, content: `${message.content}\n\n${result.context}` }
              : message,
          )
        : nextMessages;
      writeChat(chatId, {
        messages: [
          ...noted,
          {
            role: "assistant",
            content: result.reply,
            images: result.images,
            video: result.video,
          },
        ],
        title: chatTitle(noted),
      });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="-m-4 flex h-[calc(100svh-68px)] overflow-hidden bg-white">
      <aside className="flex w-60 shrink-0 flex-col border-r border-black/5 bg-white">
        <div className="px-3 pt-4">
          <button
            aria-label="New Chat"
            className="flex h-9 items-center text-sm font-medium text-[#0A0A0A] disabled:opacity-40"
            disabled={sending}
            onClick={startChat}
            type="button"
          >
            <span className="flex size-9 items-center justify-center rounded-[39px] bg-[#F5F5F5]">
              <PlusIcon className="size-4" />
            </span>
            <span className="pl-[5px] pr-4">New Chat</span>
          </button>
        </div>
        <nav aria-label="Chats" className="mt-2 flex-1 overflow-y-auto px-2 pb-4">
          <div className="flex flex-col gap-0.5">
            {session.chats.map((chat) => {
              const selected = chat.id === activeChat.id;
              const rtl = isRtlText(chat.title);
              return (
                <button
                  className={
                    selected
                      ? "truncate rounded-lg bg-[#F5F5F5] px-2 py-2 text-left text-[13px] font-medium"
                      : "truncate rounded-lg px-2 py-2 text-left text-[13px] text-muted-foreground hover:bg-muted/60"
                  }
                  dir={rtl ? "rtl" : "ltr"}
                  disabled={sending}
                  key={chat.id}
                  onClick={() => openChat(chat.id)}
                  type="button"
                >
                  {chat.title}
                </button>
              );
            })}
          </div>
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-col gap-3 border-b border-black/5 px-4 py-3">
        <div>
          <h1 className="text-lg font-semibold tracking-normal">Try skills</h1>
          <p className="text-sm text-muted-foreground">
            Choose a saved skill or plugin, or upload a zip. The chat reads that skill, asks what it still needs, and waits for confirmation before a picture or video.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <select
            aria-label="Saved package"
            className="h-9 min-w-0 flex-1 rounded-md border border-black/10 bg-white px-2 text-sm"
            disabled={reading || sending}
            onChange={(event) => void onSaved(event.target.value)}
            value={savedId}
          >
            <option value="">Choose a saved skill or plugin</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.title}
              </option>
            ))}
          </select>
          <label className="flex h-9 cursor-pointer items-center rounded-md border border-black/10 px-3 text-sm">
            Upload a zip
            <input
              accept=".zip,application/zip"
              aria-label="Upload a zip"
              className="sr-only"
              disabled={reading || sending}
              onChange={(event) => void onFile(event.target.files?.[0] ?? null)}
              type="file"
            />
          </label>
        </div>
        {loaded ? (
          <>
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <select
              aria-label="Skill"
              className="h-9 min-w-0 flex-1 rounded-md border border-black/10 bg-white px-2 text-sm"
              disabled={sending}
              onChange={(event) => onSkill(event.target.value)}
              value={skillPath}
            >
              <option value="">Whole plugin</option>
              {groups.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.items.map((skill) => (
                    <option key={skill.path} value={skill.path}>
                      {skill.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <div className="flex gap-1">
              {MODES.map((item) => (
                <button
                  aria-pressed={mode === item.id}
                  className={
                    mode === item.id
                      ? "h-9 rounded-md bg-[#0A0A2E] px-3 text-sm text-white"
                      : "h-9 rounded-md border border-black/10 px-3 text-sm"
                  }
                  disabled={sending}
                  key={item.id}
                  onClick={() => onMode(item.id)}
                  type="button"
                >
                  {item.label}
                </button>
              ))}
            </div>
            <select
              aria-label="Text model"
              className="h-9 rounded-md border border-black/10 bg-white px-2 text-sm"
              onChange={(event) => setTextModel(event.target.value)}
              value={textModel}
            >
              {textModelOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
            {mode === "picture" ? (
              <>
                <select
                  aria-label="Image model"
                  className="h-9 rounded-md border border-black/10 bg-white px-2 text-sm"
                  onChange={(event) => setImageModel(event.target.value)}
                  value={imageModel}
                >
                  {imageModelOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Image aspect ratio"
                  className="h-9 rounded-md border border-black/10 bg-white px-2 text-sm"
                  onChange={(event) => setImageAspectRatio(event.target.value as ImageAspectRatioId)}
                  value={imageAspectRatio}
                >
                  {IMAGE_ASPECT_RATIOS.filter((option) => option.id !== "auto").map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </select>
              </>
            ) : null}
            {mode === "video" ? (
              <>
                <select
                  aria-label="Video model"
                  className="h-9 rounded-md border border-black/10 bg-white px-2 text-sm"
                  onChange={(event) => setVideoModel(event.target.value)}
                  value={videoModel}
                >
                  {videoModelOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Video quality"
                  className="h-9 rounded-md border border-black/10 bg-white px-2 text-sm"
                  onChange={(event) => setVideoQuality(event.target.value as VideoQualityId)}
                  value={videoQuality}
                >
                  {VIDEO_QUALITIES.map((quality) => (
                    <option key={quality} value={quality}>
                      {quality}
                    </option>
                  ))}
                </select>
              </>
            ) : null}
          </div>
          {skillFile ? (
            <textarea
              aria-label="Skill text"
              className="h-28 w-full resize-y rounded-md border border-black/10 bg-white px-2 py-1.5 font-mono text-xs"
              dir={isRtlText(skillFile.content) ? "rtl" : "ltr"}
              onChange={(event) => editSkill(event.target.value)}
              value={skillFile.content}
            />
          ) : null}
          </>
        ) : null}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </div>
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6" ref={threadRef}>
          <div className="mx-auto flex w-full max-w-[920px] flex-col gap-6">
            {loaded && messages.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {reading
                  ? "Reading the package…"
                  : "The skill is loaded. Say what you want. It will ask one question at a time, then ask before it generates."}
              </p>
            ) : null}
            {!loaded ? (
              <p className="text-sm text-muted-foreground">
                {reading ? "Reading the package…" : "Choose a skill or plugin to start."}
              </p>
            ) : null}
            {messages.map((message, index) => {
              const rtl = isRtlText(message.content);
              return (
                <article
                  className={message.role === "user" ? "flex justify-end" : "flex justify-start"}
                  key={`${message.role}-${index}`}
                >
                  <div
                    className={
                      message.role === "user"
                        ? "max-w-[min(42rem,100%)] rounded-2xl bg-[#F0F0F0] px-4 py-3 text-[15px] leading-relaxed"
                        : "max-w-[min(42rem,100%)] text-[15px] leading-relaxed"
                    }
                    dir={rtl ? "rtl" : "ltr"}
                  >
                    <p className="whitespace-pre-wrap">{message.content}</p>
                    {message.images?.map((src, imageIndex) => (
                      <div className="mt-3" key={`${src.slice(0, 48)}-${imageIndex}`}>
                        <button
                          className="block"
                          onClick={() =>
                            setPreview({
                              kind: "image",
                              src,
                              name: `picture-${imageIndex + 1}.png`,
                            })
                          }
                          type="button"
                        >
                          <img
                            alt="Generated picture"
                            className="max-h-80 rounded-xl"
                            src={src}
                          />
                        </button>
                        <div className="mt-2 flex gap-2">
                          <button
                            className="text-xs font-medium underline"
                            onClick={() =>
                              setPreview({
                                kind: "image",
                                src,
                                name: `picture-${imageIndex + 1}.png`,
                              })
                            }
                            type="button"
                          >
                            Preview
                          </button>
                          <button
                            className="inline-flex items-center gap-1 text-xs font-medium underline"
                            onClick={() => downloadUrl(src, `picture-${imageIndex + 1}.png`)}
                            type="button"
                          >
                            <DownloadIcon className="size-3" />
                            Download
                          </button>
                        </div>
                      </div>
                    ))}
                    {message.video ? (
                      <div className="mt-3">
                        <video className="max-h-80 rounded-xl" controls src={message.video} />
                        <div className="mt-2 flex gap-2">
                          <button
                            className="text-xs font-medium underline"
                            onClick={() =>
                              setPreview({ kind: "video", src: message.video ?? "", name: "video.mp4" })
                            }
                            type="button"
                          >
                            Preview
                          </button>
                          <button
                            className="inline-flex items-center gap-1 text-xs font-medium underline"
                            onClick={() => downloadUrl(message.video ?? "", "video.mp4")}
                            type="button"
                          >
                            <DownloadIcon className="size-3" />
                            Download
                          </button>
                        </div>
                      </div>
                    ) : null}
                    {message.role === "assistant" && isDocumentReply(message.content) ? (
                      <div className="mt-2 flex gap-2">
                        <button
                          className="text-xs font-medium underline"
                          onClick={() =>
                            setPreview({
                              kind: "document",
                              text: message.content,
                              name: "document.md",
                            })
                          }
                          type="button"
                        >
                          Preview
                        </button>
                        <button
                          className="inline-flex items-center gap-1 text-xs font-medium underline"
                          onClick={() => downloadText(message.content, "document.md")}
                          type="button"
                        >
                          <DownloadIcon className="size-3" />
                          Download
                        </button>
                      </div>
                    ) : null}
                  </div>
                </article>
              );
            })}
            {sending ? (
              <p className="text-sm text-muted-foreground" role="status">
                Reading the skill…
              </p>
            ) : null}
          </div>
        </div>
        {loaded && document ? (
          <form
            className="shrink-0 px-4 pb-4"
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
          >
            <div className="mx-auto flex max-w-[920px] flex-col gap-2 rounded-[24px] bg-[rgba(0,31,189,0.03)] p-1">
              <div className="flex items-end gap-2">
                {pending.length > 0 ? (
                  <div className="flex shrink-0 gap-1 pb-2 pl-2">
                    {pending.map((item) => (
                      <button
                        aria-label={`Remove ${item.name}`}
                        key={`${item.name}-${item.base64.slice(0, 12)}`}
                        onClick={() =>
                          setPending((current) => current.filter((entry) => entry !== item))
                        }
                        type="button"
                      >
                        {item.kind === "image" ? (
                          <img
                            alt={item.name}
                            className="size-14 rounded-md object-cover"
                            src={item.url}
                          />
                        ) : (
                          <span className="flex h-14 max-w-28 items-center truncate rounded-md bg-[#F5F5F5] px-2 text-[11px]">
                            {item.name}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                ) : null}
                <textarea
                  aria-label="Message"
                  className="max-h-40 min-h-[72px] flex-1 resize-none bg-transparent px-3 py-3 text-[15px] outline-none"
                  dir={isRtlText(draft) ? "rtl" : "ltr"}
                  disabled={sending}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void send();
                    }
                  }}
                  placeholder="Talk with this skill"
                  ref={composerRef}
                  value={draft}
                />
              </div>
              <div className="flex items-center justify-between px-2 pb-1">
                <button
                  aria-label="Attach an image, logo, or document"
                  className="flex size-[30px] items-center justify-center rounded-full bg-[#F5F5F5] text-[#0A0A0A]"
                  disabled={sending}
                  onClick={() => fileRef.current?.click()}
                  type="button"
                >
                  <PaperclipIcon className="size-3.5" />
                </button>
                <button
                  aria-label="Send"
                  className="size-[30px] rounded-full bg-[#0A0A2E] text-sm text-white disabled:opacity-40"
                  disabled={sending || (!draft.trim() && pending.length === 0)}
                  type="submit"
                >
                  ↑
                </button>
                <input
                  accept="image/png,image/jpeg,image/webp,.pdf,.docx,.txt,.md,application/pdf,text/plain"
                  className="sr-only"
                  onChange={(event) => attachFiles(event.target.files)}
                  ref={fileRef}
                  type="file"
                />
              </div>
            </div>
          </form>
        ) : null}
      </div>
      </div>
      {preview ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6">
          <div className="flex max-h-full max-w-5xl flex-col gap-3 overflow-auto rounded-2xl bg-white p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-medium">{preview.name}</p>
              <div className="flex gap-2">
                <button
                  className="inline-flex items-center gap-1 rounded-md bg-[#0A0A2E] px-3 py-1.5 text-xs text-white"
                  onClick={() =>
                    preview.kind === "document"
                      ? downloadText(preview.text, preview.name)
                      : downloadUrl(preview.src, preview.name)
                  }
                  type="button"
                >
                  <DownloadIcon className="size-3" />
                  Download
                </button>
                <button className="text-sm" onClick={() => setPreview(null)} type="button">
                  Close
                </button>
              </div>
            </div>
            {preview.kind === "image" ? (
              <img alt={preview.name} className="max-h-[75vh] object-contain" src={preview.src} />
            ) : null}
            {preview.kind === "video" ? (
              <video className="max-h-[75vh]" controls src={preview.src} />
            ) : null}
            {preview.kind === "document" ? (
              <pre className="max-h-[75vh] whitespace-pre-wrap text-sm" dir={isRtlText(preview.text) ? "rtl" : "ltr"}>
                {preview.text}
              </pre>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
