"use client";

import { ArrowUpIcon, BotIcon, FolderIcon, PaperclipIcon, PlusIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { chosenSkillFile, chosenSkillName } from "@/features/development/access";
import { InlineLoader } from "@/components/ui/inline-loader";
import { Textarea } from "@/components/ui/textarea";
import {
  deletePluginMakerAction,
  deletePluginMakerChatAction,
  listPluginMakerChatsAction,
  savePluginMakerAction,
  savePluginMakerChatsAction,
  sendPluginMakerChatAction,
} from "@/features/plugin-maker/actions";
import {
  createAssetPack,
  deleteAsset,
  persistAssetPack,
  readAsset,
  restoreAssetPack,
  writeAsset,
} from "@/features/plugin-maker/asset-store";
import { bytesToDataUrl, logoThemeFromSrc, readLogoSrc, themePresentationHtml, withContentMotion, type LogoTheme } from "@/features/plugin-maker/logo-theme";
import {
  KIND_LABELS,
  PLATFORM_LABELS,
  isRtlText,
  mergeAccountChats,
  PRESENTATION_REQUEST_PREFIX,
  type AccountMakerChat,
  packageIsDue,
  preparePackage,
  packageTranscript,
  slidesToHtml,
  stampSkillName,
  stripMakerPackagePayload,
  withPresentationNavigation,
  type PluginMakerFile,
  type PluginMakerKind,
  type PluginMakerPlatform,
  type PluginMakerProject,
  type PluginMakerProjectSummary,
} from "@/features/plugin-maker/schema";
import {
  assertUploadSize,
  attachmentKind,
  attachmentMediaType,
  isDataDocument,
  listPackageFolder,
  readPluginZip,
  safeUploadName,
  type PluginMakerAsset,
} from "@/features/plugin-maker/zip-package";
import { DomainError, isDomainError } from "@/lib/errors";
import { readLocalJson, writeLocalJson } from "@/lib/local-chats";
import { developmentTryPath, ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";

type TextModelOption = { id: string; label: string };

type ChatPackage = {
  projectId: string | null;
  kind: PluginMakerKind;
  platform: PluginMakerPlatform;
  title: string;
  slug: string;
  summary: string;
  files: PluginMakerFile[];
  model: string;
  brief: string;
  assetKey: string;
  assets: PluginMakerAsset[];
};

type PendingAttachment = {
  path: string;
  mediaType: string;
  kind: "text" | "asset";
  text?: string;
  preview?: string;
};

type ChatImage = {
  path: string;
  url: string;
};

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  images?: ChatImage[];
  pkg?: ChatPackage;
};

const PLUGIN_CHAT_KEY = "plugin-maker-chats";
const PRESENTATION_CHAT_KEY = "presentation-maker-chats";

function makerChatStorageKey(maker: "plugin" | "presentation", accountId: string) {
  const base = maker === "presentation" ? PRESENTATION_CHAT_KEY : PLUGIN_CHAT_KEY;
  return accountId ? `${base}:${accountId}` : base;
}

function claimLegacyMakerChats(chatKey: string, legacyKey: string) {
  if (typeof window === "undefined" || chatKey === legacyKey) return;
  if (window.localStorage.getItem(chatKey)) return;
  const legacy = window.localStorage.getItem(legacyKey);
  if (!legacy) return;
  try {
    window.localStorage.setItem(chatKey, legacy);
  } catch {
    /* ignore quota */
  }
}

type MakerChat = {
  id: string;
  title: string;
  skillName: string;
  modelId: string;
  messages: ChatMessage[];
  updatedAt: string;
};

type MakerChatStore = {
  activeId: string;
  chats: MakerChat[];
};

function makerChatTitle(messages: ChatMessage[]) {
  const first = messages.find((message) => message.role === "user")?.content.trim();
  if (first) return first.length > 42 ? `${first.slice(0, 42)}…` : first;
  const titled = [...messages].reverse().find((message) => message.pkg?.title)?.pkg?.title;
  return titled || "New chat";
}

function createMakerChat(modelId: string, project: PluginMakerProject | null): MakerChat {
  const messages = seedMessages(project);
  return {
    id: project?.id || crypto.randomUUID(),
    title: makerChatTitle(messages),
    skillName: project ? chosenSkillName(project.files, project.title) : "",
    modelId: project?.model || modelId,
    messages,
    updatedAt: new Date().toISOString(),
  };
}

function portableMakerChat(chat: MakerChat): MakerChat {
  return {
    ...chat,
    messages: chat.messages.map((message) => ({
      ...message,
      images: message.images?.filter((image) => !image.url.startsWith("blob:")),
    })),
  };
}

function asMakerChat(value: unknown): MakerChat | null {
  if (!value || typeof value !== "object") return null;
  const chat = value as Partial<MakerChat>;
  if (typeof chat.id !== "string" || !chat.id || !Array.isArray(chat.messages)) return null;
  const messages = chat.messages.flatMap((message) => {
    if (!message || (message.role !== "user" && message.role !== "assistant")) return [];
    if (typeof message.content !== "string" || typeof message.id !== "string") return [];
    return [message];
  });
  if (messages.length === 0) return null;
  return {
    id: chat.id,
    title: typeof chat.title === "string" && chat.title.trim() ? chat.title : makerChatTitle(messages),
    skillName: typeof chat.skillName === "string" ? chat.skillName : "",
    modelId: typeof chat.modelId === "string" ? chat.modelId : "",
    messages,
    updatedAt: typeof chat.updatedAt === "string" ? chat.updatedAt : "",
  };
}

function readMakerStore(chatKey = PLUGIN_CHAT_KEY): MakerChatStore {
  const parsed = readLocalJson(chatKey);
  if (!parsed || typeof parsed !== "object") return { activeId: "", chats: [] };
  const store = parsed as Partial<MakerChatStore>;
  const chats = Array.isArray(store.chats)
    ? store.chats.flatMap((chat) => {
        const next = asMakerChat(chat);
        return next ? [next] : [];
      })
    : [];
  return {
    activeId: typeof store.activeId === "string" ? store.activeId : "",
    chats,
  };
}

function writeMakerStore(store: MakerChatStore, chatKey = PLUGIN_CHAT_KEY) {
  const chats = store.chats
    .filter((chat) => chat.messages.length > 0)
    .map(portableMakerChat);
  const payload = { activeId: store.activeId, chats };
  if (writeLocalJson(chatKey, payload)) return;
  writeLocalJson(chatKey, {
    activeId: store.activeId,
    chats: chats.map((chat) => ({
      ...chat,
      messages: chat.messages.map((message) => ({ ...message, images: undefined })),
    })),
  });
}

function scrollThread(
  node: HTMLDivElement | null,
  behavior: ScrollBehavior = "auto",
) {
  if (!node || typeof node.scrollTo !== "function") return;
  node.scrollTo({ top: node.scrollHeight, behavior });
}

function pluginMakerThoughts(prompt: string, hasPackage: boolean, due: boolean) {
  const lines = ["The agent is thinking.", "Reading the request."];
  if (hasPackage) lines.push("Reading the skill files.");
  if (hasPackage && !/[?؟]\s*$/.test(prompt.trim())) {
    lines.push("Updating the package.");
  } else if (!hasPackage && due) {
    lines.push("Writing the package.");
  } else {
    lines.push("Writing the answer.");
  }
  return lines;
}

function messageFrom(error: unknown) {
  if (isDomainError(error)) return error.message;
  return error instanceof Error ? error.message : "The package could not be prepared.";
}

function seedMessages(project: PluginMakerProject | null): ChatMessage[] {
  if (!project) return [];
  return [
    {
      id: project.id,
      role: "assistant",
      content: project.summary || `${project.title} is ready.`,
      pkg: {
        projectId: project.id,
        kind: project.kind,
        platform: project.platform,
        title: project.title,
        slug: project.slug,
        summary: project.summary,
        files: project.files,
        model: project.model,
        brief: project.brief,
        assetKey: "",
        assets: [],
      },
    },
  ];
}

function uniquePath(used: Set<string>, folder: string, name: string) {
  const safe = safeUploadName(name);
  let path = `${folder}/${safe}`;
  let count = 2;
  while (used.has(path)) {
    path = `${folder}/${count}-${safe}`;
    count += 1;
  }
  used.add(path);
  return path;
}

type IncomingAttachment = {
  path: string;
  mediaType: string;
  kind: "text" | "asset";
  text?: string;
  bytes?: Uint8Array;
};

async function readAttachments(files: File[], usedPaths: string[]) {
  const used = new Set(usedPaths);
  const extras: IncomingAttachment[] = [];
  for (const file of files) {
    const kind = attachmentKind(file.name, file.type);
    if (kind === "skip" || kind === "zip") {
      throw new DomainError(
        "plugin_maker_package",
        "Upload a zip, an image, a PDF, a Word document, or a text reference.",
      );
    }
    if (kind === "text") {
      const path =
        file.name.toLowerCase() === "skill.md"
          ? "SKILL.md"
          : uniquePath(used, "references", file.name);
      extras.push({
        path,
        mediaType: "text/plain",
        kind: "text",
        text: await file.text(),
      });
      continue;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    extras.push({
      path: uniquePath(used, isDataDocument(file.name) ? "references" : "assets", file.name),
      mediaType: attachmentMediaType(file.name, file.type),
      kind: "asset",
      bytes,
    });
  }
  return extras;
}

function placeAttachments(pkg: ChatPackage, extras: IncomingAttachment[]) {
  if (extras.length === 0) return pkg;
  const assetKey = pkg.assetKey || createAssetPack();
  const assets = [...pkg.assets];
  let files = pkg.files;
  const text = extras.filter((extra) => extra.kind === "text" && extra.text);
  if (text.length > 0) {
    files = preparePackage({
      kind: pkg.kind,
      platform: pkg.platform,
      title: pkg.title,
      summary: pkg.summary,
      files: [
        ...pkg.files,
        ...text.map((extra) => ({ path: extra.path, content: extra.text ?? "" })),
      ],
    }).files;
  }
  for (const extra of extras) {
    if (extra.kind !== "asset" || !extra.bytes) continue;
    writeAsset(assetKey, {
      path: extra.path,
      mediaType: extra.mediaType,
      bytes: extra.bytes,
    });
    assets.push({
      path: extra.path,
      mediaType: extra.mediaType,
      size: extra.bytes.byteLength,
    });
  }
  return { ...pkg, assetKey, assets, files };
}

function carriedPackage(
  base: Omit<ChatPackage, "assetKey" | "assets">,
  carried: ChatPackage | null,
  attached: PendingAttachment[],
  pendingKey: string,
): ChatPackage {
  const assetKey = carried?.assetKey || pendingKey || "";
  if (carried?.assetKey && pendingKey && carried.assetKey !== pendingKey) {
    for (const item of attached) {
      if (item.kind !== "asset") continue;
      const stored = readAsset(pendingKey, item.path);
      if (!stored) continue;
      writeAsset(carried.assetKey, {
        path: item.path,
        mediaType: item.mediaType,
        bytes: stored.bytes,
      });
    }
  }
  let files = base.files;
  const text = attached.filter((item) => item.kind === "text" && item.text);
  if (text.length > 0) {
    try {
      files = preparePackage({
        kind: base.kind,
        platform: base.platform,
        title: base.title,
        summary: base.summary,
        files: [
          ...base.files,
          ...text
            .filter((item) => !base.files.some((file) => file.path === item.path))
            .map((item) => ({ path: item.path, content: item.text ?? "" })),
        ],
      }).files;
    } catch {
      files = base.files;
    }
  }
  const byPath = new Map<string, PluginMakerAsset>();
  for (const asset of carried?.assets ?? []) byPath.set(asset.path, asset);
  for (const item of attached) {
    if (item.kind !== "asset") continue;
    byPath.set(item.path, {
      path: item.path,
      mediaType: item.mediaType,
      size: readAsset(assetKey, item.path)?.bytes.byteLength ?? 0,
    });
  }
  return { ...base, files, assetKey, assets: [...byPath.values()] };
}

export function PluginMakerStudio({
  textModels,
  defaultModelId,
  projects,
  initial,
  storageMessage,
  openRouterReady,
  maker = "plugin",
  brandLogo = null,
  accountId = "",
  accountChats = [],
}: {
  textModels: TextModelOption[];
  defaultModelId: string;
  projects: PluginMakerProjectSummary[];
  initial: PluginMakerProject | null;
  storageMessage: string | null;
  openRouterReady: boolean;
  maker?: "plugin" | "presentation";
  brandLogo?: string | null;
  accountId?: string;
  accountChats?: AccountMakerChat[];
}) {
  const chatKey = makerChatStorageKey(maker, accountId);
  const makerPath = maker === "presentation" ? ROUTES.presentationMaker : ROUTES.pluginMaker;
  const makerTitle = maker === "presentation" ? "Presentation Maker" : "Plugin Maker";
  const router = useRouter();
  const threadRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [chats, setChats] = useState<MakerChat[]>(() => [createMakerChat(defaultModelId, initial)]);
  const [activeId, setActiveId] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [activeFile, setActiveFile] = useState(initial?.files[0]?.path ?? "");
  const [preview, setPreview] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pending, setPending] = useState<PendingAttachment[]>([]);
  const pendingKeyRef = useRef("");
  const [sending, setSending] = useState(false);
  const [saving, startSave] = useTransition();
  const [logoTheme, setLogoTheme] = useState<LogoTheme | null>(null);
  const logoThemeRef = useRef<LogoTheme | null>(null);
  const [userColor, setUserColor] = useState("#0A0A2E");
  useEffect(() => {
    const saved = window.localStorage.getItem("presentation-user-color");
    if (saved && /^#[0-9a-fA-F]{6}$/.test(saved)) setUserColor(saved);
  }, []);
  const activeChat =
    chats.find((chat) => chat.id === (activeId || chats[0]?.id)) ?? chats[0];
  const messages = activeChat?.messages ?? [];
  const skillName = activeChat?.skillName ?? "";
  const modelId =
    activeChat?.modelId && textModels.some((model) => model.id === activeChat.modelId)
      ? activeChat.modelId
      : defaultModelId;
  const chatsRef = useRef(chats);
  const savedChatsRef = useRef("");
  const activeIdRef = useRef(activeChat?.id ?? "");
  chatsRef.current = chats;
  activeIdRef.current = activeChat?.id ?? "";

  function setSkillName(value: string) {
    const id = activeIdRef.current;
    setChats((current) =>
      current.map((chat) => (chat.id === id ? { ...chat, skillName: value } : chat)),
    );
  }

  function setModelId(value: string) {
    const id = activeIdRef.current;
    setChats((current) =>
      current.map((chat) => (chat.id === id ? { ...chat, modelId: value } : chat)),
    );
  }

  function setMessages(
    update: ChatMessage[] | ((current: ChatMessage[]) => ChatMessage[]),
    chatId = activeIdRef.current,
  ) {
    setChats((current) =>
      current.map((chat) => {
        if (chat.id !== chatId) return chat;
        const nextMessages = typeof update === "function" ? update(chat.messages) : update;
        return {
          ...chat,
          messages: nextMessages,
          title: makerChatTitle(nextMessages),
          updatedAt: new Date().toISOString(),
        };
      }),
    );
  }

  const isEmpty = messages.length === 0;
  const threadRtl = isRtlText(
    draft ||
      [...messages].reverse().find((message) => message.content.trim())?.content ||
      "",
  );
  const packageMessage = [...messages].reverse().find((message) => message.pkg) ?? null;
  const latestPackage = packageMessage?.pkg ?? null;
  useEffect(() => {
    let cancel = false;
    const logoAsset = latestPackage?.assets.find(
      (item) => item.mediaType.startsWith("image/") && /logo/i.test(item.path),
    );
    const stored =
      logoAsset && latestPackage?.assetKey ? readAsset(latestPackage.assetKey, logoAsset.path) : undefined;
    void (async () => {
      const uploaded = stored ? bytesToDataUrl(stored.bytes, stored.mediaType) : "";
      const src = uploaded || brandLogo || (await readLogoSrc("/bextudio-logo.png").catch(() => ""));
      const theme = src ? await logoThemeFromSrc(src) : null;
      if (cancel) return;
      logoThemeRef.current = theme;
      setLogoTheme(theme);
    })();
    return () => {
      cancel = true;
    };
  }, [brandLogo, latestPackage]);
  const trySkillLabel = latestPackage
    ? chosenSkillName(latestPackage.files, skillName || latestPackage.title)
    : "";

  const focusChat = useRef(true);

  useEffect(() => {
    if (!sending) return;
    scrollThread(threadRef.current);
  }, [sending, messages.length]);

  useEffect(() => {
    if (sending || uploading || !focusChat.current) return;
    focusChat.current = false;
    textareaRef.current?.focus();
  }, [sending, uploading, messages.length]);

  useEffect(() => {
    if (!initial?.id) return;
    let cancel = false;
    restoreAssetPack(initial.id)
      .then((restored) => {
        if (cancel || !restored) return;
        setMessages((current) =>
          current.map((message) => {
            if (message.pkg?.projectId !== initial.id) return message;
            return {
              ...message,
              pkg: { ...message.pkg, assetKey: restored.key, assets: restored.assets },
            };
          }),
        );
      })
      .catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, [initial?.id]);

  useEffect(() => {
    const legacyKey = maker === "presentation" ? PRESENTATION_CHAT_KEY : PLUGIN_CHAT_KEY;
    claimLegacyMakerChats(chatKey, legacyKey);
    const stored = readMakerStore(chatKey);
    const account = accountChats.flatMap((chat) => {
      const parsed = asMakerChat(chat);
      return parsed ? [{ ...parsed, updatedAt: chat.updatedAt || parsed.updatedAt }] : [];
    });
    const remembered = mergeAccountChats(account, stored.chats);
    setChats((current) => {
      const seeded = current[0];
      const saved = remembered.filter((chat) => chat.id !== seeded?.id);
      if (seeded && seeded.messages.length > 0) {
        const remembered = saved.find((chat) =>
          chat.messages.some((message) => message.pkg?.projectId === seeded.id),
        );
        const rest = saved.filter((chat) => chat.id !== remembered?.id);
        if (!remembered) return [seeded, ...rest];
        return [
          {
            ...remembered,
            id: seeded.id,
            messages: remembered.messages.map((message) =>
              message.pkg?.projectId === seeded.id
                ? {
                    ...message,
                    pkg: {
                      ...message.pkg,
                      files: seeded.messages.find((item) => item.pkg)?.pkg?.files ?? message.pkg.files,
                      title: seeded.title || message.pkg.title,
                    },
                  }
                : message,
            ),
          },
          ...rest,
        ];
      }
      const blank = seeded ?? createMakerChat(defaultModelId, null);
      return [blank, ...saved];
    });
    if (!initial?.id && (stored.activeId || remembered[0]?.id)) {
      setActiveId(stored.activeId || remembered.find((chat) => chat.messages.length > 0)?.id || "");
    }
    setHydrated(true);
    // Load the account history once, then keep this browser aligned with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!hydrated || !accountId) return;
    const portable = chats
      .filter((chat) => chat.messages.length > 0)
      .map((chat) => ({
        id: chat.id,
        title: chat.title,
        skillName: chat.skillName,
        modelId: chat.modelId,
        updatedAt: chat.updatedAt,
        messages: portableMakerChat(chat).messages.map((message) => ({
          id: message.id,
          role: message.role,
          content: message.content,
          pkg: message.pkg,
        })),
      }));
    const snapshot = JSON.stringify(portable);
    if (snapshot === savedChatsRef.current) return;
    const handle = window.setTimeout(() => {
      savedChatsRef.current = snapshot;
      void savePluginMakerChatsAction({ maker, chats: portable }).catch(() => undefined);
    }, 500);
    return () => window.clearTimeout(handle);
    // snapshot is the value we persist; chats is its source.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, chats, hydrated, maker]);

  useEffect(() => {
    if (!accountId) return;
    const pull = () => {
      void listPluginMakerChatsAction(maker)
        .then((result) => {
          if (!result.ok) return;
          setChats((current) => {
            const blanks = current.filter((chat) => chat.messages.length === 0);
            const remote = result.chats.flatMap((chat) => {
              const parsed = asMakerChat(chat);
              return parsed ? [parsed] : [];
            });
            const merged = mergeAccountChats(
              remote,
              current.filter((chat) => chat.messages.length > 0),
            );
            return [...blanks, ...merged];
          });
        })
        .catch(() => undefined);
      router.refresh();
    };
    window.addEventListener("focus", pull);
    return () => window.removeEventListener("focus", pull);
  }, [accountId, maker, router]);

  useEffect(() => {
    if (!hydrated) return;
    writeMakerStore({ activeId: activeChat?.id ?? "", chats }, chatKey);
  }, [activeChat?.id, chatKey, chats, hydrated]);

  function scrollToEnd() {
    requestAnimationFrame(() => scrollThread(threadRef.current, "smooth"));
  }

  function updatePackageFile(messageId: string, path: string, content: string) {
    setMessages((current) =>
      current.map((message) => {
        if (message.id !== messageId || !message.pkg) return message;
        return {
          ...message,
          pkg: {
            ...message.pkg,
            files: message.pkg.files.map((file) =>
              file.path === path ? { ...file, content } : file,
            ),
          },
        };
      }),
    );
  }

  function updateAssetText(messageId: string, path: string, content: string) {
    const bytes = new TextEncoder().encode(content);
    setMessages((current) =>
      current.map((message) => {
        if (message.id !== messageId || !message.pkg) return message;
        const asset = message.pkg.assets.find((item) => item.path === path);
        if (!asset || !message.pkg.assetKey) return message;
        writeAsset(message.pkg.assetKey, {
          path,
          mediaType: asset.mediaType,
          bytes,
        });
        return {
          ...message,
          pkg: {
            ...message.pkg,
            assets: message.pkg.assets.map((item) =>
              item.path === path ? { ...item, size: bytes.byteLength } : item,
            ),
          },
        };
      }),
    );
  }

  async function send() {
    const text = draft.trim();
    const note = pending
      .map((item) =>
        item.kind === "text" && item.text
          ? `Attached ${item.path}:\n${item.text.slice(0, 4_000)}`
          : `Attached ${item.path}.`,
      )
      .join("\n\n");
    const skillLine = messages.length === 0 && skillName.trim() ? `Skill name: ${skillName.trim()}` : "";
    const presentationLine =
      maker === "presentation" && !latestPackage ? PRESENTATION_REQUEST_PREFIX : "";
    const content = [presentationLine, skillLine, text, note].filter(Boolean).join("\n\n");
    if (!content || sending) return;
    if (!openRouterReady) return;
    const chatId = activeIdRef.current;
    const shown = text;
    const carried = latestPackage;
    const carriedPending = pending;
    const carriedKey = pendingKeyRef.current;
    const history = messages.map((message) => ({
      role: message.role,
      content: message.pkg
        ? packageTranscript({
            content: message.content,
            kind: message.pkg.kind,
            platform: message.pkg.platform,
            title: message.pkg.title,
            files: message.pkg.files,
            assets: message.pkg.assets,
          })
        : message.content,
    }));
    const nextMessages = [
      ...history,
      { role: "user" as const, content },
    ];
    const images = pending.flatMap((item) =>
      item.preview ? [{ path: item.path, url: item.preview }] : [],
    );
    const attached = pendingAsExtras(pending, carriedKey);
    const packageUpdate =
      latestPackage && attached.length > 0 ? placeAttachments(latestPackage, attached) : null;
    setMessages((current) => {
      const base = packageUpdate
        ? current.map((message) =>
            message.pkg === latestPackage ? { ...message, pkg: packageUpdate } : message,
          )
        : current;
      return [
        ...base,
        { id: crypto.randomUUID(), role: "user", content: shown, images },
      ];
    }, chatId);
    setDraft("");
    setPending([]);
    pendingKeyRef.current = "";
    setError(null);
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    scrollToEnd();
    setSending(true);
    try {
      const result = await sendPluginMakerChatAction({
        model: modelId,
        messages: nextMessages,
      });
      if (!result.ok || !result.reply) {
        setError(result.ok ? "No reply came back." : result.message);
        return;
      }
      const generated = result.package;
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: stripMakerPackagePayload(result.reply ?? ""),
          pkg: generated
            ? carriedPackage(
                {
                  projectId: carried?.projectId ?? null,
                  kind: generated.kind,
                  platform: generated.platform,
                  title: skillName.trim() || generated.title,
                  slug: generated.slug,
                  summary: generated.summary,
                  files:
                    generated.kind === "presentation"
                      ? themedPackageFiles(stampSkillName(generated.files, skillName))
                      : stampSkillName(generated.files, skillName),
                  model: generated.model,
                  brief: generated.brief,
                },
                carried,
                carriedPending,
                carriedKey,
              )
            : undefined,
        },
      ], chatId);
      if (generated) setActiveFile(generated.files[0]?.path ?? "");
      if (generated && maker === "presentation") {
        try {
          const prepared = preparePackage({
            kind: generated.kind,
            platform: generated.platform,
            title: skillName.trim() || generated.title,
            summary: generated.summary,
            files: themedPackageFiles(stampSkillName(generated.files, skillName)),
          });
          const saved = await savePluginMakerAction({
            projectId: carried?.projectId,
            kind: generated.kind,
            platform: generated.platform,
            provider: "openrouter",
            model: generated.model,
            brief: generated.brief || content,
            title: prepared.title,
            summary: prepared.summary,
            files: prepared.files,
          });
          if (saved.ok && saved.projectId) {
            const projectId = saved.projectId;
            setMessages((current) => {
              let stamped = false;
              return [...current].reverse().map((message) => {
                if (stamped || !message.pkg) return message;
                stamped = true;
                return {
                  ...message,
                  pkg: { ...message.pkg, projectId },
                };
              }).reverse();
            }, chatId);
            router.refresh();
          }
        } catch {
          /* The deck is still in this chat if the account save fails. */
        }
      }
      scrollToEnd();
    } finally {
      focusChat.current = true;
      setSending(false);
    }
  }

  async function uploadFiles(list: FileList | null) {
    const selected = [...(list ?? [])];
    if (selected.length === 0 || sending || uploading) return;
    const chatId = activeIdRef.current;
    setError(null);
    setUploading(true);
    try {
      for (const file of selected) assertUploadSize(file);
      const zip = selected.find((file) => attachmentKind(file.name) === "zip");
      const rest = selected.filter((file) => file !== zip);
      if (zip) {
        const loaded = await readPluginZip(zip);
        const assetKey = createAssetPack();
        for (const asset of loaded.assets) {
          writeAsset(assetKey, {
            path: asset.path,
            mediaType: asset.mediaType,
            bytes: asset.bytes,
          });
        }
        const extras = await readAttachments(rest, [
          ...loaded.files.map((file) => file.path),
          ...loaded.assets.map((asset) => asset.path),
        ]);
        const merged = placeAttachments(
          {
            projectId: null,
            kind: loaded.kind,
            platform: loaded.platform,
            title: skillName.trim() || loaded.title,
            slug: loaded.slug,
            summary: loaded.summary,
            files: stampSkillName(loaded.files, skillName),
            model: modelId,
            brief: `Uploaded ${zip.name}.`,
            assetKey,
            assets: loaded.assets.map(({ path, mediaType, size }) => ({ path, mediaType, size })),
          },
          extras,
        );
        const omitted = loaded.omitted.length
          ? ` Some large text files were left out of the editor: ${loaded.omitted.slice(0, 8).join(", ")}.`
          : "";
        setMessages((current) => [
          ...current,
          { id: crypto.randomUUID(), role: "user" as const, content: `Uploaded ${zip.name}.` },
          {
            id: crypto.randomUUID(),
            role: "assistant",
            content: `${loaded.summary} Ask me about a skill, or tell me what to change.${omitted}`,
            pkg: merged,
          },
        ], chatId);
        setActiveFile(merged.files[0]?.path ?? "");
        scrollToEnd();
        return;
      }
      const extras = await readAttachments(rest, [
        ...(latestPackage?.files.map((file) => file.path) ?? []),
        ...(latestPackage?.assets.map((asset) => asset.path) ?? []),
        ...pending.map((item) => item.path),
      ]);
      const previews = extras.flatMap((extra) => {
        if (extra.kind !== "asset" || !extra.bytes || !extra.mediaType.startsWith("image/")) return [];
        return [
          {
            path: extra.path,
            url: URL.createObjectURL(
              new Blob([Uint8Array.from(extra.bytes)], { type: extra.mediaType }),
            ),
          },
        ];
      });
      const key = pendingKeyRef.current || latestPackage?.assetKey || createAssetPack();
      pendingKeyRef.current = key;
      for (const extra of extras) {
        if (extra.kind === "asset" && extra.bytes) {
          writeAsset(key, { path: extra.path, mediaType: extra.mediaType, bytes: extra.bytes });
        }
      }
      const previewByPath = new Map(previews.map((item) => [item.path, item.url]));
      setPending((current) => [
        ...current,
        ...extras.map((extra) => ({
          path: extra.path,
          mediaType: extra.mediaType,
          kind: extra.kind,
          text: extra.kind === "text" ? extra.text : undefined,
          preview: previewByPath.get(extra.path),
        })),
      ]);
    } catch (caught) {
      setError(messageFrom(caught));
    } finally {
      setUploading(false);
      focusChat.current = true;
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function activeLogoTheme() {
    return logoTheme ? { ...logoTheme, user: userColor } : null;
  }

  function paintPresentation(html: string) {
    const theme = activeLogoTheme() ?? logoThemeRef.current;
    const painted = theme
      ? themePresentationHtml(html, { ...theme, user: userColor })
      : withContentMotion(html, userColor);
    return withPresentationNavigation(painted);
  }

  function themedPresentation(html: string) {
    return paintPresentation(html);
  }

  function themedPackageFiles(files: PluginMakerFile[]) {
    if (!files.some((file) => file.path === "presentation.html")) return files;
    return files.map((file) =>
      file.path === "presentation.html"
        ? { ...file, content: paintPresentation(file.content) }
        : file,
    );
  }

  function presentationHtmlContent(pkg: ChatPackage) {
    const themed = themedPackageFiles(pkg.files);
    return (
      themed.find((file) => file.path === "presentation.html")?.content ||
      slidesToHtml(
        themed.find((file) => file.path === "slides.md")?.content ?? "",
        pkg.title,
      )
    );
  }

  function downloadHtml(pkg: ChatPackage) {
    setError(null);
    let slug = pkg.slug;
    try {
      slug = preparePackage({
        kind: pkg.kind,
        platform: pkg.platform,
        title: pkg.title,
        summary: pkg.summary,
        files: pkg.files,
      }).slug;
    } catch {
      /* keep package slug */
    }
    const html = presentationHtmlContent(pkg);
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${slug || "presentation"}.html`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function download(pkg: ChatPackage) {
    setError(null);
    let files = pkg.files;
    let slug = pkg.slug;
    try {
      const prepared = preparePackage({
        kind: pkg.kind,
        platform: pkg.platform,
        title: pkg.title,
        summary: pkg.summary,
        files: pkg.files,
      });
      files = themedPackageFiles(prepared.files);
      slug = prepared.slug;
    } catch {
      files = pkg.files;
    }
    const JSZip = (await import("jszip")).default;
    const zip = new JSZip();
    const folder = zip.folder(slug) ?? zip;
    for (const file of files) folder.file(file.path, file.content);
    for (const asset of pkg.assets) {
      const stored = readAsset(pkg.assetKey, asset.path);
      if (stored) folder.file(asset.path, stored.bytes);
    }
    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${slug}.zip`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function savePackage(pkg: ChatPackage, content: string, thenTry = false) {
    const picked = chosenSkillFile(pkg.files, skillName || pkg.title);
    setError(null);
    let prepared: ReturnType<typeof preparePackage>;
    try {
      prepared = preparePackage(pkg);
      prepared = { ...prepared, files: themedPackageFiles(prepared.files) };
    } catch (caught) {
      setError(messageFrom(caught));
      return;
    }
    startSave(async () => {
      const result = await savePluginMakerAction({
        projectId: pkg.projectId,
        kind: pkg.kind,
        platform: pkg.platform,
        provider: "openrouter",
        model: pkg.model || modelId,
        brief: pkg.brief || content,
        title: prepared.title,
        summary: prepared.summary,
        files: prepared.files,
      });
      if (!result.ok || !result.projectId) {
        setError(result.ok ? "The package could not be saved." : result.message);
        return;
      }
      if (pkg.assetKey) {
        try {
          await persistAssetPack(result.projectId, pkg.assetKey);
        } catch {
          setError("The text was saved. The images were too large to keep in this browser.");
        }
      }
      const saved = prepared.files.find((file) => file.path === picked?.path);
      const nextSkill = saved
        ? chosenSkillName([saved])
        : picked
          ? chosenSkillName([picked])
          : "";
      const chatId = activeIdRef.current;
      const nextChats = chatsRef.current.map((chat) => {
        if (chat.id !== chatId) return chat;
        let stamped = false;
        const nextMessages = [...chat.messages].reverse().map((message) => {
          if (stamped || !message.pkg) return message;
          stamped = true;
          return {
            ...message,
            pkg: { ...message.pkg, projectId: result.projectId ?? message.pkg.projectId },
          };
        }).reverse();
        return {
          ...chat,
          messages: nextMessages,
          title: makerChatTitle(nextMessages),
          updatedAt: new Date().toISOString(),
        };
      });
      writeMakerStore({ activeId: chatId, chats: nextChats }, chatKey);
      setChats(nextChats);
      if (thenTry && nextSkill) {
        router.push(developmentTryPath(result.projectId, nextSkill));
        return;
      }
      router.push(`${makerPath}/${result.projectId}`);
      router.refresh();
    });
  }

  return (
    <div className="-m-4 relative flex h-[calc(100svh-68px)] overflow-hidden bg-white text-foreground">
      <aside className="hidden h-full min-h-0 w-60 shrink-0 flex-col overflow-hidden border-r border-black/5 bg-white md:flex">
        <div className="px-3 pt-4">
          <Button
            className="h-9 gap-0 rounded-md bg-transparent p-0 text-sm font-medium text-[#0A0A0A] shadow-none hover:bg-transparent"
            onClick={() => {
              if ((activeChat?.messages.length ?? 0) === 0) return;
              const chat = createMakerChat(modelId, null);
              const next = [chat, ...chatsRef.current];
              setChats(next);
              setActiveId(chat.id);
              setDraft("");
              setPending([]);
              pendingKeyRef.current = "";
              setError(null);
              writeMakerStore({ activeId: chat.id, chats: next }, chatKey);
            }}
            type="button"
            variant="ghost"
          >
            <span className="flex size-9 items-center justify-center rounded-[39px] bg-[#F5F5F5] shadow-xs">
              <PlusIcon className="size-4" />
            </span>
            <span className="flex h-9 items-center pl-[5px] pr-4">New chat</span>
          </Button>
        </div>
        <nav aria-label="Chats" className="mt-2 min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-2">
          {chats.every((chat) => chat.messages.length === 0) ? (
            <p className="px-2 py-6 text-xs text-muted-foreground">
              Chats show up here as soon as you send a message.
            </p>
          ) : (
            [...chats]
              .filter((chat) => chat.messages.length > 0)
              .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
              .map((chat) => {
                const selected = chat.id === activeChat?.id;
                return (
                  <div
                    className={cn(
                      "flex items-center gap-1 rounded-md px-1 py-1 hover:bg-[#F5F5F5]",
                      selected && "bg-[#F5F5F5]",
                    )}
                    key={chat.id}
                  >
                    <button
                      className={cn(
                        "min-w-0 flex-1 truncate rounded-md px-1 py-1 text-left text-sm",
                        selected && "font-medium",
                        isRtlText(chat.title) && "text-right",
                      )}
                      dir={isRtlText(chat.title) ? "rtl" : "ltr"}
                      onClick={() => {
                        setActiveId(chat.id);
                        setDraft("");
                        setPending([]);
                        pendingKeyRef.current = "";
                        setError(null);
                      }}
                      type="button"
                    >
                      {chat.title}
                    </button>
                    <button
                      aria-label="Delete chat"
                      className="rounded p-1 text-muted-foreground hover:text-destructive"
                      onClick={() => {
                        const nextChats = chatsRef.current.filter((item) => item.id !== chat.id);
                        const withBlank = nextChats.some((item) => item.messages.length === 0)
                          ? nextChats
                          : [createMakerChat(modelId, null), ...nextChats];
                        const nextActive =
                          withBlank.find((item) => item.id === activeIdRef.current)?.id ??
                          withBlank.find((item) => item.messages.length > 0)?.id ??
                          withBlank[0]?.id ??
                          "";
                        setChats(withBlank);
                        setActiveId(nextActive);
                        setDraft("");
                        setPending([]);
                        pendingKeyRef.current = "";
                        setError(null);
                        writeMakerStore({ activeId: nextActive, chats: withBlank }, chatKey);
                        void deletePluginMakerChatAction(chat.id).catch(() => undefined);
                      }}
                      type="button"
                    >
                      <Trash2Icon className="size-3.5" />
                    </button>
                  </div>
                );
              })
          )}
        </nav>
        <nav aria-label="Saved packages" className="max-h-48 shrink-0 space-y-0.5 overflow-y-auto border-t border-black/5 px-2 py-3">
          {projects.length === 0 ? (
            <p className="px-2 py-2 text-xs text-muted-foreground">
              {maker === "presentation" ? "Saved presentations show up here." : "Saved skills show up here."}
            </p>
          ) : (
            projects.map((project) => (
              <Link
                className={cn(
                  "block rounded-md px-2 py-2 text-sm hover:bg-[#F5F5F5]",
                  project.id === initial?.id && "bg-[#F5F5F5]",
                  isRtlText(project.title) && "text-right",
                )}
                dir={isRtlText(project.title) ? "rtl" : "ltr"}
                href={`${makerPath}/${project.id}`}
                key={project.id}
              >
                <span className="block truncate font-medium underline underline-offset-2">{project.title}</span>
                <span className="text-xs text-muted-foreground">
                  {PLATFORM_LABELS[project.platform]} {KIND_LABELS[project.kind]}
                </span>
              </Link>
            ))
          )}
        </nav>
      </aside>

      <main className="relative flex min-w-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8" ref={threadRef}>
          <div className="mx-auto flex w-full max-w-[920px] flex-col gap-8">
            {messages.map((message) => (
              <article
                className={cn("flex", message.role === "user" ? "justify-end" : "justify-start")}
                key={message.id}
              >
                <div
                  className={cn(
                    "max-w-[85%] text-[14px] leading-6",
                    message.role === "user"
                      ? "max-w-[min(42rem,85%)] rounded-2xl bg-[#F0F0F0] px-4 py-3 text-[15px] leading-relaxed"
                      : message.pkg
                        ? "w-full min-w-0 text-[15px] leading-relaxed"
                        : "w-full min-w-0 max-w-[min(42rem,100%)] text-[15px] leading-relaxed",
                  )}
                >
                  {message.role === "user" && (message.images?.length || message.content) ? (
                    <div
                      className={cn(
                        "flex items-end gap-3",
                        isRtlText(message.content) && "flex-row-reverse",
                      )}
                    >
                      {message.images && message.images.length > 0 ? (
                        <div className="flex shrink-0 flex-wrap gap-2">
                          {message.images.map((image) => (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              alt={fileNameOf(image.path)}
                              className="size-16 rounded-md object-cover"
                              key={image.path}
                              src={image.url}
                            />
                          ))}
                        </div>
                      ) : null}
                      {message.content ? (
                        <p
                          className={cn(
                            "min-w-0 whitespace-pre-wrap",
                            isRtlText(message.content) && "text-right",
                          )}
                          dir={isRtlText(message.content) ? "rtl" : "ltr"}
                        >
                          {message.content}
                        </p>
                      ) : null}
                    </div>
                  ) : message.content ? (
                    <p
                      className={cn(
                        "whitespace-pre-wrap",
                        isRtlText(message.content) && "text-right",
                      )}
                      dir={isRtlText(message.content) ? "rtl" : "ltr"}
                    >
                      {message.role === "assistant"
                        ? stripMakerPackagePayload(message.content)
                        : message.content}
                    </p>
                  ) : null}
                  {message.pkg ? (
                    <>
                    <PackageCard
                      activeFile={activeFile}
                      messageId={message.id}
                      onActiveFile={setActiveFile}
                      onChangeAsset={updateAssetText}
                      onChangeFile={updatePackageFile}
                      onPreview={() => setPreview((current) => !current)}
                      pkg={message.pkg}
                      preview={preview && message.pkg === latestPackage}
                      previewHtml={themedPresentation(
                        message.pkg.files.find((file) => file.path === "presentation.html")?.content ||
                          slidesToHtml(
                            message.pkg.files.find((file) => file.path === "slides.md")?.content ?? "",
                            message.pkg.title,
                          ),
                      )}
                    />
                    {packageMessage && latestPackage && message.id === packageMessage.id ? (
                      <div className="mt-3 flex w-full flex-row flex-wrap items-center justify-center gap-2 rounded-xl border border-white/70 bg-white/40 p-3 backdrop-blur-sm">
                        <Button
                          className="whitespace-nowrap border border-[#E7D7A8] bg-[#FFF6D8] text-[#7A5B12] shadow-none hover:bg-[#FBE8B0]"
                          disabled={saving || Boolean(storageMessage)}
                          onClick={() => savePackage(latestPackage, packageMessage.content)}
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          {saving ? "Saving…" : "Save"}
                        </Button>
                        {latestPackage.kind === "presentation" || maker === "presentation" ? (
                          <Button
                            className="whitespace-nowrap border border-[#C7E8D9] bg-[#EAF8F1] text-[#1F6B45] shadow-none hover:bg-[#D9F1E4]"
                            onClick={() => downloadHtml(latestPackage)}
                            size="sm"
                            type="button"
                            variant="outline"
                          >
                            Download HTML
                          </Button>
                        ) : null}
                        <Button
                          className="whitespace-nowrap border border-[#B9D4FB] bg-[#E7F1FF] text-[#1D4E89] shadow-none hover:bg-[#D6E7FF]"
                          onClick={() => void download(latestPackage)}
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          Download zip
                        </Button>
                        {trySkillLabel ? (
                          <Button
                            className="whitespace-nowrap border border-[#B7E0C2] bg-[#E5F7EA] text-[#1F6B3A] shadow-none hover:bg-[#D4F0DC]"
                            disabled={saving || Boolean(storageMessage)}
                            onClick={() => savePackage(latestPackage, packageMessage.content, true)}
                            size="sm"
                            type="button"
                            variant="outline"
                          >
                            Try your skill
                          </Button>
                        ) : null}
                        {latestPackage.projectId ? (
                          <Button
                            className="whitespace-nowrap border border-[#F3C2C2] bg-[#FDECEC] text-[#8C2F2F] shadow-none hover:bg-[#F8DADA]"
                            onClick={() => {
                              const projectId = latestPackage.projectId;
                              if (!projectId || !window.confirm("Delete this saved package?")) return;
                              startSave(async () => {
                                const result = await deletePluginMakerAction(projectId);
                                if (!result.ok) {
                                  setError(result.message);
                                  return;
                                }
                                router.push(makerPath);
                                router.refresh();
                              });
                            }}
                            size="sm"
                            type="button"
                            variant="outline"
                          >
                            Delete
                          </Button>
                        ) : null}
                      </div>
                    ) : null}
                    </>
                  ) : null}
                </div>
              </article>
            ))}
            {sending || uploading ? (
              <article className="flex justify-start">
                <ThoughtProcess
                  lines={
                    uploading && !sending
                      ? ["Reading the skill files.", "The agent is thinking."]
                      : pluginMakerThoughts(
                          [...messages].reverse().find((message) => message.role === "user")
                            ?.content ?? "",
                          Boolean(latestPackage),
                          packageIsDue(
                            messages.map((message) => ({
                              role: message.role,
                              content: message.content,
                            })),
                          ),
                        )
                  }
                />
              </article>
            ) : null}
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
          <div className="mx-auto flex w-full max-w-[920px] flex-col">
            {isEmpty ? (
              <div className="mb-6 text-center">
                <h1 className="text-2xl font-semibold tracking-normal">{makerTitle}</h1>
                <p className="mt-2 text-sm text-muted-foreground">
                  {maker === "presentation"
                    ? "Describe the deck. Persian text is set right to left in Vazirmatn."
                    : "Say what you want. It asks a few questions, one at a time, then asks before it writes the package."}
                </p>
                <label className="mx-auto mt-4 block max-w-sm text-left">
                  <span className="mb-1 block text-xs font-medium text-[#0A0A0A]">
                    {maker === "presentation" ? "Presentation name" : "Skill name"}
                  </span>
                  <input
                    aria-label={maker === "presentation" ? "Presentation name" : "Skill name"}
                    className="h-9 w-full rounded-md border border-black/10 bg-white px-3 text-sm outline-none focus:border-black/30"
                    dir={isRtlText(skillName) ? "rtl" : "ltr"}
                    onChange={(event) => setSkillName(event.target.value)}
                    placeholder={maker === "presentation" ? "Presentation name" : "Skill name"}
                    value={skillName}
                  />
                </label>
              </div>
            ) : null}
            <div className="w-full rounded-[24px] bg-[rgba(0,31,189,0.03)] p-[4px] shadow-[0_0_20px_rgba(16,16,89,0.04),0_16px_50px_rgba(16,16,89,0.17)] outline outline-1 outline-white/90 backdrop-blur-[24px]">
              <form
                className="flex min-h-[88px] flex-col justify-between rounded-[20px] bg-white px-2 py-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  send();
                }}
              >
                {error ? (
                  <p className="px-3 pt-1 text-xs text-destructive">{error}</p>
                ) : null}
                <div className={cn("flex items-end gap-2", threadRtl && "flex-row-reverse")}>
                  {pending.length > 0 ? (
                    <div className="flex shrink-0 flex-wrap gap-1 pb-1">
                      {pending.map((item) => (
                        <button
                          aria-label={`Remove ${fileNameOf(item.path)}`}
                          className="relative"
                          key={item.path}
                          onClick={() => {
                            if (item.preview) URL.revokeObjectURL(item.preview);
                            if (pendingKeyRef.current) deleteAsset(pendingKeyRef.current, item.path);
                            setPending((current) => current.filter((entry) => entry.path !== item.path));
                          }}
                          type="button"
                        >
                          {item.preview ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              alt={fileNameOf(item.path)}
                              className="size-14 rounded-md object-cover"
                              src={item.preview}
                            />
                          ) : (
                            <span className="flex h-14 max-w-28 items-center truncate rounded-md bg-[#F5F5F5] px-2 text-[11px] text-[#0A0A0A]">
                              {isDataDocument(item.path) ? `Data · ${fileNameOf(item.path)}` : fileNameOf(item.path)}
                            </span>
                          )}
                          <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-[#0A0A0A] text-[10px] text-white">
                            ×
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                  <Textarea
                    className={cn(
                      "max-h-40 min-h-8 min-w-0 flex-1 resize-none border-0 bg-transparent px-3 py-1.5 text-[13px] shadow-none focus-visible:ring-0",
                      threadRtl && "text-right",
                    )}
                    dir={threadRtl ? "rtl" : "ltr"}
                    disabled={sending || !openRouterReady}
                    id="plugin-maker-chat"
                    onChange={(event) => {
                      setDraft(event.target.value);
                      event.target.style.height = "auto";
                      event.target.style.height = `${Math.min(event.target.scrollHeight, 160)}px`;
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                        event.preventDefault();
                        send();
                      }
                    }}
                    placeholder={`Message ${makerTitle}`}
                    ref={textareaRef}
                    rows={1}
                    value={draft}
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <label className="flex h-[30px] cursor-pointer items-center gap-1 rounded-[60px] bg-[#F5F5F5] px-2 text-xs font-medium leading-none text-[#0A0A0A]">
                      <BotIcon className="size-3.5 opacity-70" />
                      <select
                        aria-label="LLM model"
                        className="cursor-pointer border-0 bg-transparent pr-1 text-xs font-medium text-[#0A0A0A] focus:outline-none"
                        onChange={(event) => setModelId(event.target.value)}
                        value={modelId}
                      >
                        {textModels.map((model) => (
                          <option key={model.id} value={model.id}>
                            {model.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    {maker === "presentation" || latestPackage?.kind === "presentation" ? (
                      <label className="flex h-[30px] items-center gap-1 rounded-[60px] bg-[#F5F5F5] px-2 text-xs font-medium text-[#0A0A0A]">
                        Your color
                        <input
                          aria-label="Your color"
                          className="size-4 cursor-pointer border-0 bg-transparent p-0"
                          onChange={(event) => {
                            const next = event.target.value;
                            setUserColor(next);
                            window.localStorage.setItem("presentation-user-color", next);
                          }}
                          type="color"
                          value={userColor}
                        />
                      </label>
                    ) : null}
                    <button
                      aria-label="Upload a zip, image, document, or reference"
                      className="flex size-[30px] items-center justify-center rounded-full bg-[#F5F5F5] text-[#0A0A0A] disabled:opacity-50"
                      disabled={sending || uploading || !openRouterReady}
                      onClick={() => fileInputRef.current?.click()}
                      type="button"
                    >
                      <PaperclipIcon className="size-3.5" />
                    </button>
                    <input
                      accept=".zip,image/*,.pdf,.doc,.docx,.md,.txt,.json,.yaml,.yml,.svg,application/zip,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      className="hidden"
                      multiple
                      onChange={(event) => void uploadFiles(event.target.files)}
                      ref={fileInputRef}
                      type="file"
                    />
                  </div>
                  <Button
                    aria-label={sending ? "Running" : "Send"}
                    className="size-[30px] rounded-full bg-[#0A0A2E] p-0 text-[#FAFAFA] shadow-xs hover:bg-[#0A0A2E]/90 disabled:opacity-50"
                    disabled={(!draft.trim() && pending.length === 0) || sending || uploading || !openRouterReady}
                    type="submit"
                  >
                    {sending ? (
                      <InlineLoader label="The agent is thinking" size={16} />
                    ) : (
                      <ArrowUpIcon className="size-4" strokeWidth={2.4} />
                    )}
                  </Button>
                </div>
              </form>
            </div>
            {isEmpty ? (
              <p className="mt-3 text-center text-[11px] text-muted-foreground">
                {openRouterReady
                  ? "OpenRouter answers with the model you pick."
                  : "Set OPENROUTER_API_KEY to start the chat."}
                {storageMessage ? ` ${storageMessage}` : ""}
              </p>
            ) : storageMessage ? (
              <p className="mt-2 text-center text-[11px] text-muted-foreground">{storageMessage}</p>
            ) : null}
          </div>
        </div>
      </main>
    </div>
  );
}

function PackageCard({
  pkg,
  messageId,
  activeFile,
  preview,
  previewHtml,
  onActiveFile,
  onChangeAsset,
  onChangeFile,
  onPreview,
}: {
  pkg: ChatPackage;
  messageId: string;
  activeFile: string;
  preview: boolean;
  previewHtml: string;
  onActiveFile: (path: string) => void;
  onChangeAsset: (messageId: string, path: string, content: string) => void;
  onChangeFile: (messageId: string, path: string, content: string) => void;
  onPreview: () => void;
}) {
  const [folder, setFolder] = useState("");
  const selectedFile = pkg.files.find((item) => item.path === activeFile);
  const selectedAsset = selectedFile
    ? undefined
    : pkg.assets.find((item) => item.path === activeFile);
  const file = selectedFile ?? (selectedAsset ? undefined : pkg.files[0]);
  const entries = [
    ...pkg.files.map((item) => ({
      path: item.path,
      kind: "file" as const,
      mediaType: "text/plain",
    })),
    ...pkg.assets.map((item) => ({
      path: item.path,
      kind: "asset" as const,
      mediaType: item.mediaType,
    })),
  ].sort((left, right) => left.path.localeCompare(right.path));
  const listing = listPackageFolder(entries, folder);
  const openPath = selectedAsset?.path ?? file?.path;
  const parent = parentFolder(folder);
  return (
    <div className="mt-3 min-w-0 max-w-full space-y-3 rounded-2xl border border-black/10 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p
            className={cn("font-medium", isRtlText(pkg.title) && "text-right")}
            dir={isRtlText(pkg.title) ? "rtl" : "ltr"}
          >
            {pkg.title}
          </p>
          <p className="text-xs text-muted-foreground">
            {PLATFORM_LABELS[pkg.platform]} {KIND_LABELS[pkg.kind]} · {pkg.slug}.zip
          </p>
        </div>
        {pkg.kind === "presentation" ? (
          <Button onClick={onPreview} size="sm" type="button" variant="outline">
            {preview ? "Hide preview" : "Preview"}
          </Button>
        ) : null}
      </div>
      {preview ? (
        <iframe
          className="h-[420px] w-full rounded-md border border-border bg-white"
          sandbox="allow-scripts"
          srcDoc={previewHtml}
          title="Presentation preview"
        />
      ) : (
        <div className="grid min-w-0 items-stretch gap-3 lg:grid-cols-[18rem_minmax(0,1fr)]">
          <div className="flex h-80 min-h-80 flex-col overflow-hidden rounded-md border border-black/10 bg-[#FAFAFA]">
            <p className="shrink-0 truncate border-b border-black/10 bg-white px-2 py-1.5 text-[11px] text-muted-foreground" title={folder || "Package"}>
              {folder || "Package"} · {entries.length} files
            </p>
            <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
              {folder ? (
                <button
                  className="flex h-11 w-full shrink-0 flex-col justify-center border-b border-black/5 px-2 text-left hover:bg-white"
                  onClick={() => setFolder(parent)}
                  type="button"
                >
                  <span className="truncate text-xs font-medium text-[#0A0A0A]">..</span>
                  <span className="truncate text-[11px] text-muted-foreground">{parent || "Package"}</span>
                </button>
              ) : null}
              {listing.folders.map((item) => (
                <button
                  className="flex h-11 w-full shrink-0 items-center gap-2 border-b border-black/5 px-2 text-left hover:bg-white"
                  key={item.path}
                  onClick={() => setFolder(item.path)}
                  title={item.path}
                  type="button"
                >
                  <FolderIcon className="size-3.5 shrink-0 text-[#0A0A0A]" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium text-[#0A0A0A]">{item.name}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {item.count} {item.count === 1 ? "file" : "files"}
                    </span>
                  </span>
                </button>
              ))}
              {listing.files.map((item) => (
                <button
                  className={cn(
                    "flex h-11 w-full shrink-0 flex-col justify-center border-b border-black/5 px-2 text-left",
                    item.path === openPath ? "bg-white" : "hover:bg-white",
                  )}
                  key={`${item.kind}:${item.path}`}
                  onClick={() => onActiveFile(item.path)}
                  title={item.path}
                  type="button"
                >
                  <span className="truncate text-xs font-medium text-[#0A0A0A]">{fileNameOf(item.path)}</span>
                  <span className="truncate text-[11px] text-muted-foreground">
                    {entryHint(item.path, item.mediaType, item.kind)}
                  </span>
                </button>
              ))}
            </div>
          </div>
          {file ? (
            <Textarea
              className="h-80 min-h-80 w-full resize-none overflow-y-auto font-mono text-xs"
              dir={isRtlText(file.content) ? "rtl" : "ltr"}
              onChange={(event) => onChangeFile(messageId, file.path, event.target.value)}
              readOnly={file.path === "presentation.html"}
              value={file.content}
            />
          ) : selectedAsset ? (
            <AssetPanel
              asset={selectedAsset}
              assetKey={pkg.assetKey}
              onChange={(content) => onChangeAsset(messageId, selectedAsset.path, content)}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}

function pendingAsExtras(items: PendingAttachment[], key: string): IncomingAttachment[] {
  const extras: IncomingAttachment[] = [];
  for (const item of items) {
    if (item.kind === "text" && item.text) {
      extras.push({
        path: item.path,
        mediaType: item.mediaType,
        kind: "text",
        text: item.text,
      });
      continue;
    }
    const stored = key ? readAsset(key, item.path) : undefined;
    if (!stored) continue;
    extras.push({
      path: item.path,
      mediaType: stored.mediaType || item.mediaType,
      kind: "asset",
      bytes: stored.bytes,
    });
  }
  return extras;
}

function parentFolder(folder: string) {
  const parts = folder.split("/").filter(Boolean);
  parts.pop();
  return parts.join("/");
}

function fileNameOf(path: string) {
  return path.split("/").filter(Boolean).at(-1) ?? path;
}

function fileListLabel(path: string) {
  const parts = path.split("/").filter(Boolean);
  const fileName = parts.at(-1) ?? path;
  const parent = parts.at(-2);
  if (fileName === "SKILL.md" && parent && parent !== "skills") {
    return { name: parent, folder: fileName };
  }
  const folder = parts.length > 1 ? parts.slice(0, -1).slice(-2).join("/") : path;
  return { name: fileName, folder };
}

function entryHint(path: string, mediaType: string, kind: "file" | "asset") {
  const lower = path.toLowerCase();
  if (lower.endsWith("/skill.md") || lower === "skill.md") return "Skill";
  if (mediaType === "application/pdf" || lower.endsWith(".pdf")) return "PDF";
  if (
    mediaType === "application/msword" ||
    mediaType.includes("wordprocessingml") ||
    lower.endsWith(".doc") ||
    lower.endsWith(".docx")
  ) {
    return "Document";
  }
  if (mediaType.startsWith("image/")) return "Image";
  if (mediaType.startsWith("audio/")) return "Audio";
  if (mediaType.startsWith("video/")) return "Video";
  if (lower.includes("/references/") || lower.startsWith("references/") || mediaType.startsWith("text/")) {
    return "Reference";
  }
  return kind === "file" ? "File" : "Asset";
}

function AssetPanel({
  assetKey,
  asset,
  onChange,
}: {
  assetKey: string;
  asset: PluginMakerAsset;
  onChange: (content: string) => void;
}) {
  const isImage = asset.mediaType.startsWith("image/");
  const isText = asset.mediaType.startsWith("text/");
  const [preview, setPreview] = useState("");

  useEffect(() => {
    if (!isImage || !assetKey) return;
    const stored = readAsset(assetKey, asset.path);
    if (!stored) return;
    const url = URL.createObjectURL(
      new Blob([Uint8Array.from(stored.bytes)], { type: asset.mediaType }),
    );
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [asset.mediaType, asset.path, assetKey, isImage]);

  if (isImage) {
    return (
      <div className="flex h-80 min-h-80 items-center justify-center overflow-hidden rounded-md border border-black/10 bg-[#FAFAFA] p-3">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img alt="" className="max-h-full max-w-full object-contain" src={preview} />
        ) : (
          <p className="break-all text-xs text-muted-foreground">{asset.path}</p>
        )}
      </div>
    );
  }

  if (isText) {
    const stored = assetKey ? readAsset(assetKey, asset.path) : undefined;
    const text = stored ? new TextDecoder().decode(stored.bytes) : "";
    return (
      <Textarea
        className="h-80 min-h-80 w-full resize-none overflow-y-auto font-mono text-xs"
        dir={isRtlText(text) ? "rtl" : "ltr"}
        onChange={(event) => onChange(event.target.value)}
        value={text}
      />
    );
  }

  return (
    <div className="flex h-80 min-h-80 flex-col justify-center gap-2 rounded-md border border-black/10 bg-[#FAFAFA] px-4">
      <p className="text-sm font-medium">{fileListLabel(asset.path).name}</p>
      <p className="break-all font-mono text-xs text-muted-foreground">{asset.path}</p>
      <p className="text-xs text-muted-foreground">This file stays in the zip.</p>
    </div>
  );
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
      aria-label={line}
      aria-live="polite"
      className="py-1 text-sm leading-relaxed text-muted-foreground"
      role="status"
    >
      {line.slice(0, typed)}
      <span
        aria-hidden
        className="ml-px inline-block h-[0.9em] w-px animate-pulse bg-current align-middle"
      />
    </p>
  );
}
