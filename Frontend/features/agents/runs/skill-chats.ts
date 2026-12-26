export type SkillChatRun = {
  id: string;
  createdAt: string | null;
  promptExcerpt: string;
};

export function skillChatRunsFromHistory(
  runs: ReadonlyArray<{
    id: string;
    createdAt: string | null;
    startedAt?: string | null;
    promptExcerpt: string;
  }>,
): SkillChatRun[] {
  return runs.map((run) => ({
    id: run.id,
    createdAt: run.startedAt ?? run.createdAt,
    promptExcerpt: run.promptExcerpt,
  }));
}

export function skillChatMemoryKey({
  brandChat,
  vipSkillKey,
  agentKey,
}: {
  brandChat?: boolean;
  vipSkillKey?: string | null;
  agentKey: string;
}) {
  if (brandChat) return "BRAND_CHAT";
  const skill = vipSkillKey?.trim();
  return skill || agentKey;
}

export type SkillChat = {
  id: string;
  title: string;
  since: string;
  until: string | null;
  pinned: boolean;
  runIds: string[];
  updatedAt: string;
};

export type SkillChatIndex = {
  activeId: string;
  resumedAt: string;
  chats: SkillChat[];
  deletedRunIds: string[];
};

const EMPTY_TITLE = "New chat";
const TITLE_LIMIT = 72;

export type SocialClick = {
  prompt: string;
  sentAt: string;
};

/**
 * Social replies finish long after the click, so createdAt puts the first
 * question last. Clicks recorded in the browser restore send order.
 */
export function orderRunsByClicks<T extends { promptExcerpt: string }>(
  runs: readonly T[],
  clicks: readonly SocialClick[],
  sentOf: (run: T) => number,
  savedOf: (run: T) => number,
): Array<{ run: T; sent: number }> {
  const savedOrder = [...runs].sort(
    (left, right) => sentOf(left) - sentOf(right) || savedOf(left) - savedOf(right),
  );
  const usage = new Map<string, number>();
  const stamped = savedOrder.map((run) => {
    const prompt = run.promptExcerpt.trim();
    const nth = usage.get(prompt) ?? 0;
    usage.set(prompt, nth + 1);
    const hit = clicks.filter((click) => click.prompt.trim() === prompt)[nth];
    const clicked = Date.parse(hit?.sentAt ?? "");
    return { run, sent: Number.isFinite(clicked) ? clicked : sentOf(run) };
  });
  stamped.sort(
    (left, right) => left.sent - right.sent || savedOf(left.run) - savedOf(right.run),
  );
  return stamped;
}

export function skillChatTitle(prompt: string) {
  const clean = prompt.replace(/\s+/g, " ").trim();
  if (!clean) return EMPTY_TITLE;
  if (clean.length <= TITLE_LIMIT) return clean;
  return `${clean.slice(0, TITLE_LIMIT - 1)}…`;
}

export function skillChatStorageKey(agentKey: string) {
  return `agent-skill-chats:${agentKey}`;
}

function chatId() {
  return globalThis.crypto.randomUUID();
}

function parsedTime(value: string | null | undefined) {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

function byTime(left: SkillChatRun, right: SkillChatRun) {
  return (parsedTime(left.createdAt) ?? 0) - (parsedTime(right.createdAt) ?? 0);
}

function inWindow(chat: SkillChat, created: number) {
  const since = parsedTime(chat.since);
  if (since !== null && created + 1000 < since) return false;
  const until = parsedTime(chat.until);
  if (until !== null && created >= until) return false;
  return true;
}

function withTitle(chat: SkillChat, runs: readonly SkillChatRun[]) {
  if (chat.title !== EMPTY_TITLE) return chat;
  const prompts = new Map(runs.map((run) => [run.id, run.promptExcerpt]));
  for (const id of chat.runIds) {
    const prompt = prompts.get(id) ?? "";
    if (prompt.trim()) return { ...chat, title: skillChatTitle(prompt) };
  }
  return chat;
}

function blankChat(now: string, since = now): SkillChat {
  return {
    id: chatId(),
    title: EMPTY_TITLE,
    since,
    until: null,
    pinned: false,
    runIds: [],
    updatedAt: now,
  };
}

export function createSkillChatIndex(
  runs: readonly SkillChatRun[],
  legacySince = "",
  now = new Date().toISOString(),
): SkillChatIndex {
  const ordered = [...runs].sort(byTime);
  const since = parsedTime(legacySince);
  const earlier =
    since === null
      ? []
      : ordered.filter((run) => {
          const created = parsedTime(run.createdAt);
          return created !== null && created + 1000 < since;
        });
  const earlierIds = new Set(earlier.map((run) => run.id));
  const current = ordered.filter((run) => !earlierIds.has(run.id));
  const chats: SkillChat[] = [];
  if (earlier.length > 0) {
    const firstPrompt =
      earlier.find((run) => run.promptExcerpt.trim())?.promptExcerpt ?? "";
    chats.push({
      id: chatId(),
      title: skillChatTitle(firstPrompt),
      since: earlier[0]?.createdAt ?? "",
      until: legacySince,
      pinned: false,
      runIds: earlier.map((run) => run.id),
      updatedAt: earlier[earlier.length - 1]?.createdAt ?? now,
    });
  }
  const active = withTitle(
    {
      ...blankChat(now, since === null ? "" : legacySince),
      runIds: current.map((run) => run.id),
      updatedAt: current[current.length - 1]?.createdAt ?? now,
    },
    current,
  );
  chats.push(active);
  return {
    activeId: active.id,
    resumedAt: now,
    chats,
    deletedRunIds: [],
  };
}

export function syncSkillChats(
  index: SkillChatIndex,
  runs: readonly SkillChatRun[],
): SkillChatIndex {
  const deleted = new Set(index.deletedRunIds);
  const claimed = new Set(index.chats.flatMap((chat) => chat.runIds));
  const extra = new Map<string, string[]>();
  const resumed = parsedTime(index.resumedAt);

  for (const run of [...runs].sort(byTime)) {
    if (!run.id || deleted.has(run.id) || claimed.has(run.id)) continue;
    const created = parsedTime(run.createdAt);
    if (created !== null && resumed !== null && created + 1000 >= resumed) {
      const bucket = extra.get(index.activeId) ?? [];
      bucket.push(run.id);
      extra.set(index.activeId, bucket);
      claimed.add(run.id);
      continue;
    }
    const owner =
      created === null
        ? undefined
        : index.chats.find((chat) => inWindow(chat, created));
    const targetId = owner?.id ?? index.activeId;
    const bucket = extra.get(targetId) ?? [];
    bucket.push(run.id);
    extra.set(targetId, bucket);
    claimed.add(run.id);
  }

  let changed = false;
  const chats = index.chats.map((chat) => {
    const added = extra.get(chat.id) ?? [];
    const next =
      added.length > 0
        ? { ...chat, runIds: [...chat.runIds, ...added], updatedAt: chat.updatedAt }
        : chat;
    const titled = withTitle(next, runs);
    if (titled !== chat) changed = true;
    return titled;
  });
  return changed ? { ...index, chats } : index;
}

/** Drop runs saved from another brand member so each person's sheets stay their own. */
export function forgetUnownedSkillChatRuns(
  index: SkillChatIndex,
  ownedRunIds: ReadonlySet<string>,
  runs: readonly SkillChatRun[] = [],
): SkillChatIndex {
  const prompts = new Map(runs.map((run) => [run.id, run.promptExcerpt]));
  let changed = false;
  const chats = index.chats.flatMap((chat) => {
    const runIds = chat.runIds.filter((id) => ownedRunIds.has(id));
    const removed = runIds.length !== chat.runIds.length;
    if (runIds.length === 0 && chat.id !== index.activeId) {
      changed = true;
      return [];
    }
    const excerpts = runIds
      .map((id) => prompts.get(id) ?? "")
      .filter((prompt) => prompt.trim());
    const titleOwned =
      !removed ||
      chat.title === EMPTY_TITLE ||
      excerpts.length === 0 ||
      excerpts.some((prompt) => skillChatTitle(prompt) === chat.title);
    const title =
      runIds.length === 0
        ? EMPTY_TITLE
        : titleOwned
          ? chat.title
          : skillChatTitle(excerpts[0] ?? "");
    if (!removed && title === chat.title) return [chat];
    changed = true;
    return [{ ...chat, runIds, title }];
  });
  if (!changed) return index;
  if (chats.length === 0) {
    const fresh = blankChat(index.resumedAt || new Date().toISOString());
    return {
      ...index,
      activeId: fresh.id,
      chats: [fresh],
      deletedRunIds: index.deletedRunIds.filter((id) => ownedRunIds.has(id)),
    };
  }
  const activeId = chats.some((chat) => chat.id === index.activeId)
    ? index.activeId
    : chats[chats.length - 1]!.id;
  return {
    ...index,
    activeId,
    chats,
    deletedRunIds: index.deletedRunIds.filter((id) => ownedRunIds.has(id)),
  };
}

export function claimRunIds(index: SkillChatIndex, runIds: readonly string[]) {
  const deleted = new Set(index.deletedRunIds);
  const claimed = new Set(index.chats.flatMap((chat) => chat.runIds));
  const extra = runIds.filter((id) => id && !deleted.has(id) && !claimed.has(id));
  if (extra.length === 0) return index;
  return {
    ...index,
    chats: index.chats.map((chat) =>
      chat.id === index.activeId
        ? { ...chat, runIds: [...chat.runIds, ...extra] }
        : chat,
    ),
  };
}

export function startSkillChat(index: SkillChatIndex, now: string) {
  const active = index.chats.find((chat) => chat.id === index.activeId);
  if (active && active.runIds.length === 0 && active.title === EMPTY_TITLE) {
    return index.resumedAt === now ? index : { ...index, resumedAt: now };
  }
  const chats = index.chats.map((chat) =>
    chat.id === index.activeId ? { ...chat, until: chat.until ?? now } : chat,
  );
  const next = blankChat(now);
  return {
    activeId: next.id,
    resumedAt: now,
    chats: [...chats, next],
    deletedRunIds: index.deletedRunIds,
  };
}

export function openSkillChat(index: SkillChatIndex, id: string, now: string) {
  if (!index.chats.some((chat) => chat.id === id) || index.activeId === id) {
    return index;
  }
  return {
    ...index,
    activeId: id,
    resumedAt: now,
    chats: index.chats.map((chat) =>
      chat.id === index.activeId && !chat.until
        ? { ...chat, until: now, updatedAt: now }
        : chat,
    ),
  };
}

export function pinSkillChat(index: SkillChatIndex, id: string, pinned: boolean) {
  if (!index.chats.some((chat) => chat.id === id && chat.pinned !== pinned)) {
    return index;
  }
  return {
    ...index,
    chats: index.chats.map((chat) =>
      chat.id === id ? { ...chat, pinned } : chat,
    ),
  };
}

export function deleteSkillChat(index: SkillChatIndex, id: string, now: string) {
  const target = index.chats.find((chat) => chat.id === id);
  if (!target) return index;
  const chats = index.chats.filter((chat) => chat.id !== id);
  const deletedRunIds = [...index.deletedRunIds, ...target.runIds];
  if (chats.length === 0) {
    const fresh = blankChat(now);
    return {
      activeId: fresh.id,
      resumedAt: now,
      chats: [fresh],
      deletedRunIds,
    };
  }
  const activeId =
    index.activeId === id
      ? [...chats].sort(
          (left, right) =>
            (parsedTime(right.updatedAt) ?? 0) - (parsedTime(left.updatedAt) ?? 0),
        )[0]?.id ?? chats[0].id
      : index.activeId;
  return {
    ...index,
    activeId,
    resumedAt: index.activeId === id ? now : index.resumedAt,
    chats,
    deletedRunIds,
  };
}

export function listSkillChats(index: SkillChatIndex) {
  const newestId = [...index.chats].sort(
    (left, right) => (parsedTime(right.since) ?? 0) - (parsedTime(left.since) ?? 0),
  )[0]?.id;
  return [...index.chats].sort((left, right) => {
    const leftNewest = left.id === newestId;
    const rightNewest = right.id === newestId;
    if (leftNewest !== rightNewest) return leftNewest ? -1 : 1;
    if (left.pinned !== right.pinned) return left.pinned ? -1 : 1;
    return (parsedTime(right.updatedAt) ?? 0) - (parsedTime(left.updatedAt) ?? 0);
  });
}

export function hiddenRunIdsForActive(
  index: SkillChatIndex,
  runs: readonly { id: string }[],
) {
  const active = index.chats.find((chat) => chat.id === index.activeId);
  const members = new Set(active?.runIds ?? []);
  const deleted = new Set(index.deletedRunIds);
  return runs
    .map((run) => run.id)
    .filter((id) => deleted.has(id) || !members.has(id));
}

export function parseSkillChatIndex(raw: string): SkillChatIndex | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SkillChatIndex>;
    if (!parsed || !Array.isArray(parsed.chats) || parsed.chats.length === 0) {
      return null;
    }
    const chats = parsed.chats.flatMap((chat) => {
      if (!chat || typeof chat.id !== "string" || !chat.id) return [];
      const runIds = Array.isArray(chat.runIds)
        ? chat.runIds.filter((id): id is string => typeof id === "string" && id.length > 0)
        : [];
      return [
        {
          id: chat.id,
          title:
            typeof chat.title === "string" && chat.title.trim()
              ? chat.title.trim().slice(0, TITLE_LIMIT)
              : EMPTY_TITLE,
          since: typeof chat.since === "string" ? chat.since : "",
          until: typeof chat.until === "string" && chat.until ? chat.until : null,
          pinned: chat.pinned === true,
          runIds,
          updatedAt:
            typeof chat.updatedAt === "string" && chat.updatedAt
              ? chat.updatedAt
              : chat.since || new Date(0).toISOString(),
        } satisfies SkillChat,
      ];
    });
    if (chats.length === 0) return null;
    const activeId = chats.some((chat) => chat.id === parsed.activeId)
      ? (parsed.activeId as string)
      : chats[chats.length - 1].id;
    return {
      activeId,
      resumedAt:
        typeof parsed.resumedAt === "string" && parsed.resumedAt
          ? parsed.resumedAt
          : new Date(0).toISOString(),
      chats,
      deletedRunIds: Array.isArray(parsed.deletedRunIds)
        ? parsed.deletedRunIds.filter(
            (id): id is string => typeof id === "string" && id.length > 0,
          )
        : [],
    };
  } catch {
    return null;
  }
}
