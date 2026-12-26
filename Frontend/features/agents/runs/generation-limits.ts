/** Maximum images when the user explicitly asks for several. Default generation is 1. */
const DEFAULT_SKILL_IMAGE_COUNT = 4;
const DEFAULT_SKILL_VIDEO_DURATION_SECONDS = 5;
/** Light chat budget. Override any of these in .env. */
const DEFAULT_SKILL_CHAT_RECENT_TURNS = 8;
const DEFAULT_SKILL_CHAT_HISTORY_TURNS = 200;
const DEFAULT_SKILL_CHAT_TURN_CHARS = 1500;
const DEFAULT_SKILL_CHAT_SUMMARY_CHARS = 1500;
const DEFAULT_SKILL_PACKAGE_CHARS = 16_000;
const DEFAULT_SKILL_CHAT_MAX_TOKENS = 4000;

function positiveInteger(raw: string | undefined, fallback: number) {
  const parsed = Number.parseInt(raw ?? "", 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return parsed;
}

export function skillImageCount() {
  return positiveInteger(process.env.SKILL_IMAGE_COUNT, DEFAULT_SKILL_IMAGE_COUNT);
}

/** Turns sent to the model with their own text. Older turns become one summary. */
export function skillChatRecentTurns() {
  return positiveInteger(
    process.env.SKILL_CHAT_RECENT_TURNS,
    DEFAULT_SKILL_CHAT_RECENT_TURNS,
  );
}

/** Oldest turns dropped before the summary is built. */
export function skillChatHistoryTurns() {
  return Math.max(
    skillChatRecentTurns(),
    positiveInteger(
      process.env.SKILL_CHAT_HISTORY_TURNS,
      DEFAULT_SKILL_CHAT_HISTORY_TURNS,
    ),
  );
}

/** Characters kept from each earlier user or assistant turn. */
export function skillChatTurnChars() {
  return positiveInteger(
    process.env.SKILL_CHAT_TURN_CHARS,
    DEFAULT_SKILL_CHAT_TURN_CHARS,
  );
}

/** Characters kept for the summary of turns older than the recent window. */
export function skillChatSummaryChars() {
  return positiveInteger(
    process.env.SKILL_CHAT_SUMMARY_CHARS,
    DEFAULT_SKILL_CHAT_SUMMARY_CHARS,
  );
}

/** Characters of skill rules plus intake sent with one chat call. */
export function skillPackageChars() {
  return positiveInteger(process.env.SKILL_PACKAGE_CHARS, DEFAULT_SKILL_PACKAGE_CHARS);
}

/** Completion cap for a skill chat call. */
export function skillChatMaxTokens() {
  return positiveInteger(
    process.env.SKILL_CHAT_MAX_TOKENS,
    DEFAULT_SKILL_CHAT_MAX_TOKENS,
  );
}

const IMAGE_WORD = `(?:عکس|تصویر|تصاویر|images?|photos?|pictures?|posters?|پوستر)`;

const IMAGE_COUNT_PATTERNS: Array<{ pattern: RegExp; count: number }> = [
  { pattern: /(?:^|[^\d\u06F0-\u06F9])(?:10|۱۰)\s*تا\s*(?:عکس|تصویر|تصاویر)/gu, count: 10 },
  { pattern: /ده\s*تا\s*(?:عکس|تصویر|تصاویر)/gu, count: 10 },
  { pattern: /\b(?:ten|10)\s+(?:images|photos|pictures|posters)\b/giu, count: 10 },
  { pattern: /(?:^|[^\d\u06F0-\u06F9])(?:9|۹)\s*تا\s*(?:عکس|تصویر|تصاویر)/gu, count: 9 },
  { pattern: /\b(?:nine|9)\s+(?:images|photos|pictures|posters)\b/giu, count: 9 },
  { pattern: /(?:^|[^\d\u06F0-\u06F9])(?:8|۸)\s*تا\s*(?:عکس|تصویر|تصاویر)/gu, count: 8 },
  { pattern: /هشت\s*تا\s*(?:عکس|تصویر|تصاویر)/gu, count: 8 },
  { pattern: /\b(?:eight|8)\s+(?:images|photos|pictures|posters)\b/giu, count: 8 },
  { pattern: /(?:^|[^\d\u06F0-\u06F9])(?:7|۷)\s*تا\s*(?:عکس|تصویر|تصاویر)/gu, count: 7 },
  { pattern: /هفت\s*تا\s*(?:عکس|تصویر|تصاویر)/gu, count: 7 },
  { pattern: /\b(?:seven|7)\s+(?:images|photos|pictures|posters)\b/giu, count: 7 },
  { pattern: /(?:^|[^\d\u06F0-\u06F9])(?:6|۶)\s*تا\s*(?:عکس|تصویر|تصاویر)/gu, count: 6 },
  { pattern: /شش\s*تا\s*(?:عکس|تصویر|تصاویر)/gu, count: 6 },
  { pattern: /\b(?:six|6)\s+(?:images|photos|pictures|posters)\b/giu, count: 6 },
  { pattern: /(?:^|[^\d\u06F0-\u06F9])(?:5|۵)\s*تا\s*(?:عکس|تصویر|تصاویر)/gu, count: 5 },
  { pattern: /پنج\s*تا\s*(?:عکس|تصویر|تصاویر)/gu, count: 5 },
  { pattern: /\b(?:five|5)\s+(?:images|photos|pictures|posters)\b/giu, count: 5 },
  { pattern: /(?:^|[^\d\u06F0-\u06F9])(?:4|۴)\s*تا\s*(?:عکس|تصویر|تصاویر)/gu, count: 4 },
  { pattern: /چهار\s*(?:تا\s*)?(?:عکس|تصویر|تصاویر)/gu, count: 4 },
  { pattern: /\b(?:four|4)\s+(?:images|photos|pictures|posters)\b/giu, count: 4 },
  { pattern: /(?:^|[^\d\u06F0-\u06F9])(?:3|۳)\s*تا\s*(?:عکس|تصویر|تصاویر)/gu, count: 3 },
  { pattern: /سه\s*(?:تا\s*)?(?:عکس|تصویر|تصاویر)/gu, count: 3 },
  { pattern: /\b(?:three|3)\s+(?:images|photos|pictures|posters)\b/giu, count: 3 },
  { pattern: /(?:^|[^\d\u06F0-\u06F9])(?:2|۲)\s*تا\s*(?:عکس|تصویر|تصاویر)/gu, count: 2 },
  { pattern: /دو\s*(?:تا\s*)?(?:عکس|تصویر|تصاویر)/gu, count: 2 },
  { pattern: /\b(?:two|2)\s+(?:images|photos|pictures|posters)\b/giu, count: 2 },
  { pattern: /(?:^|[^\d\u06F0-\u06F9])(?:1|۱)\s*تا\s*(?:عکس|تصویر|تصاویر)/gu, count: 1 },
  { pattern: /یک\s*(?:تا\s*)?(?:عکس|تصویر|تصاویر)/gu, count: 1 },
  { pattern: /\b(?:one|1)\s+(?:image|photo|picture|poster)\b/giu, count: 1 },
];

const SEVERAL_IMAGES = new RegExp(
  `چند\\s*تا\\s*${IMAGE_WORD}|چند\\s*${IMAGE_WORD}|several\\s+${IMAGE_WORD}|multiple\\s+${IMAGE_WORD}|a\\s+few\\s+${IMAGE_WORD}`,
  "iu",
);

/** Prefer the latest user turn so an older "چند تا عکس" does not force extras forever. */
function latestUserTurn(text: string) {
  const lines = text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.at(-1) ?? text.trim();
}

export function requestedImageCount(text: string) {
  const max = skillImageCount();
  const scope = latestUserTurn(text);
  let latest: { index: number; count: number } | null = null;
  for (const item of IMAGE_COUNT_PATTERNS) {
    for (const match of scope.matchAll(item.pattern)) {
      const index = match.index ?? 0;
      if (!latest || index >= latest.index) latest = { index, count: item.count };
    }
  }
  if (latest) return Math.min(max, Math.max(1, latest.count));
  if (SEVERAL_IMAGES.test(scope)) return max;
  return 1;
}

export function skillVideoDurationSeconds() {
  return positiveInteger(
    process.env.SKILL_VIDEO_DURATION_SECONDS,
    DEFAULT_SKILL_VIDEO_DURATION_SECONDS,
  );
}
