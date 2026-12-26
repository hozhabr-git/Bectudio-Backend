import { DomainError } from "@/lib/errors";

import { contentMotif } from "@/features/plugin-maker/logo-theme";
import { VAZIRMATN_WOFF2 } from "@/features/plugin-maker/vazirmatn-face";

export const PLUGIN_MAKER_KINDS = ["skill", "plugin", "presentation"] as const;
export const PLUGIN_MAKER_PLATFORMS = [
  "claude",
  "gpt",
  "cursor",
  "generic",
] as const;

export type PluginMakerKind = (typeof PLUGIN_MAKER_KINDS)[number];
export type PluginMakerPlatform = (typeof PLUGIN_MAKER_PLATFORMS)[number];

export type PluginMakerFile = {
  path: string;
  content: string;
};

export type PluginMakerProjectSummary = {
  id: string;
  title: string;
  kind: PluginMakerKind;
  platform: PluginMakerPlatform;
  updatedLabel: string;
};

export type PluginMakerProject = PluginMakerProjectSummary & {
  slug: string;
  provider: string;
  model: string;
  brief: string;
  summary: string;
  files: PluginMakerFile[];
};

export type ProviderEnv = Record<string, string | undefined>;

export type TextProviderId =
  | "openrouter"
  | "openai"
  | "anthropic"
  | "google"
  | "groq"
  | "together";

export type TextProviderSpec = {
  id: TextProviderId;
  label: string;
  envKeys: readonly string[];
  modelEnv: readonly string[];
  defaultModel: string;
};

export const TEXT_PROVIDERS: readonly TextProviderSpec[] = [
  {
    id: "openrouter",
    label: "OpenRouter",
    envKeys: ["OPENROUTER_API_KEY"],
    modelEnv: ["PLUGIN_MAKER_MODEL", "OPENROUTER_MODEL", "LLM_MODEL"],
    defaultModel: "anthropic/claude-sonnet-4.5",
  },
  {
    id: "openai",
    label: "OpenAI",
    envKeys: ["OPENAI_API_KEY"],
    modelEnv: ["PLUGIN_MAKER_OPENAI_MODEL", "OPENAI_MODEL"],
    defaultModel: "gpt-4.1",
  },
  {
    id: "anthropic",
    label: "Anthropic",
    envKeys: ["ANTHROPIC_API_KEY"],
    modelEnv: ["PLUGIN_MAKER_ANTHROPIC_MODEL", "ANTHROPIC_MODEL"],
    defaultModel: "claude-sonnet-4-5",
  },
  {
    id: "google",
    label: "Google Gemini",
    envKeys: ["GEMINI_API_KEY", "GOOGLE_API_KEY"],
    modelEnv: ["PLUGIN_MAKER_GOOGLE_MODEL", "GEMINI_MODEL", "GOOGLE_MODEL"],
    defaultModel: "gemini-2.5-flash",
  },
  {
    id: "groq",
    label: "Groq",
    envKeys: ["GROQ_API_KEY"],
    modelEnv: ["PLUGIN_MAKER_GROQ_MODEL", "GROQ_MODEL"],
    defaultModel: "llama-3.3-70b-versatile",
  },
  {
    id: "together",
    label: "Together",
    envKeys: ["TOGETHER_API_KEY"],
    modelEnv: ["PLUGIN_MAKER_TOGETHER_MODEL", "TOGETHER_MODEL"],
    defaultModel: "meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo",
  },
];

export const PROVIDER_ENV_NAMES = [
  "PLUGIN_MAKER_PROVIDER",
  "LLM_PROVIDER",
  ...TEXT_PROVIDERS.flatMap((provider) => [
    ...provider.envKeys,
    ...provider.modelEnv,
  ]),
];

export const KIND_LABELS: Record<PluginMakerKind, string> = {
  skill: "Skill",
  plugin: "Plugin",
  presentation: "Presentation",
};

export const PLATFORM_LABELS: Record<PluginMakerPlatform, string> = {
  claude: "Claude",
  gpt: "GPT",
  cursor: "Cursor",
  generic: "Generic",
};

export type AccountMakerChat = {
  id: string;
  title: string;
  skillName: string;
  modelId: string;
  messages: unknown[];
  updatedAt: string;
};

export function mergeAccountChats<T extends { id: string; updatedAt: string }>(
  account: T[],
  local: T[],
) {
  const byId = new Map<string, T>();
  for (const chat of account) byId.set(chat.id, chat);
  for (const chat of local) {
    const current = byId.get(chat.id);
    if (!current || current.updatedAt < chat.updatedAt) byId.set(chat.id, chat);
  }
  return [...byId.values()].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}

const MAX_FILE_CHARS = 220_000;
const MAX_BRIEF_CHARS = 12_000;
const MODEL_PATTERN = /^[A-Za-z0-9_.:/@-]{1,120}$/;

const ALLOWED_EXTENSIONS = new Set([
  "md",
  "txt",
  "json",
  "yaml",
  "yml",
  "toml",
  "html",
  "css",
  "py",
  "sh",
  "js",
  "ts",
  "svg",
]);

export function isPluginMakerKind(value: string): value is PluginMakerKind {
  return (PLUGIN_MAKER_KINDS as readonly string[]).includes(value);
}

export function isPluginMakerPlatform(
  value: string,
): value is PluginMakerPlatform {
  return (PLUGIN_MAKER_PLATFORMS as readonly string[]).includes(value);
}

export function isTextProviderId(value: string): value is TextProviderId {
  return TEXT_PROVIDERS.some((provider) => provider.id === value);
}

export function textProviderSpec(id: string) {
  return TEXT_PROVIDERS.find((provider) => provider.id === id) ?? null;
}

export function snapshotProviderEnv(
  read: (name: string) => string | undefined,
): ProviderEnv {
  const env: ProviderEnv = {};
  for (const name of PROVIDER_ENV_NAMES) {
    env[name] = read(name)?.trim() ?? "";
  }
  return env;
}

export function configuredTextProviders(env: ProviderEnv) {
  return TEXT_PROVIDERS.filter((provider) =>
    provider.envKeys.some((key) => Boolean(env[key]?.trim())),
  ).map((provider) => ({ id: provider.id, label: provider.label }));
}

export function pickDefaultProviderId(
  availableIds: readonly string[],
  env: ProviderEnv,
) {
  const requested = (env.PLUGIN_MAKER_PROVIDER || env.LLM_PROVIDER || "openrouter")
    .trim()
    .toLowerCase();
  if (availableIds.includes(requested)) return requested;
  if (availableIds.includes("openrouter")) return "openrouter";
  return availableIds[0] ?? null;
}

export function resolveProviderModel(
  providerId: string,
  env: ProviderEnv,
  override?: string,
) {
  const requested = override?.trim() ?? "";
  if (requested) {
    if (!MODEL_PATTERN.test(requested)) {
      throw new DomainError(
        "plugin_maker_model",
        "Model ids can use letters, numbers, and . _ : / @ - only.",
      );
    }
    return requested;
  }

  const provider = textProviderSpec(providerId);
  if (!provider) {
    throw new DomainError(
      "plugin_maker_provider",
      "Choose a provider that has an API key configured.",
    );
  }

  for (const name of provider.modelEnv) {
    const value = env[name]?.trim();
    if (value) return value;
  }
  return provider.defaultModel;
}

export function slugifyPackageName(value: string) {
  const slug = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug || "generated-package";
}

export function formatBlurb(kind: PluginMakerKind, platform: PluginMakerPlatform) {
  if (kind === "presentation") {
    return "A Marp slide deck plus a browser file you can open offline. Edit slides.md, then save or download.";
  }
  if (kind === "skill" && platform === "claude") {
    return "A Claude skill folder. Install it at .claude/skills/<name>/ or ~/.claude/skills/<name>/.";
  }
  if (kind === "skill" && platform === "gpt") {
    return "A Codex skill with SKILL.md and agents/openai.yaml. Install it at ~/.codex/skills/<name>/.";
  }
  if (kind === "skill" && platform === "cursor") {
    return "A Cursor skill. Install it at .cursor/skills/<name>/ or .agents/skills/<name>/.";
  }
  if (kind === "plugin" && platform === "claude") {
    return "A Claude Code plugin with .claude-plugin/plugin.json, a skill, and a slash command.";
  }
  if (kind === "plugin" && platform === "gpt") {
    return "A Codex skill plus Custom GPT instructions and conversation starters.";
  }
  if (kind === "plugin" && platform === "cursor") {
    return "A Cursor skill pack with a skill file and a short install readme.";
  }
  if (kind === "skill") {
    return "One SKILL.md that Claude, Codex, and Cursor can all read. The readme lists each install folder.";
  }
  return "A portable package: SKILL.md, plugin.json, and a readme with install folders for Claude, GPT, and Cursor.";
}

export function extractHtmlDocument(raw: string) {
  const start = raw.search(/<!doctype html|<html\b/i);
  if (start < 0) return null;
  let slice = raw.slice(start);
  const closed = slice.match(/<\/html>/i);
  const escapedClosed = slice.match(/<\\\/html>/i);
  if (closed && (!escapedClosed || (closed.index ?? 0) <= (escapedClosed.index ?? 0))) {
    slice = slice.slice(0, (closed.index ?? 0) + closed[0].length);
  } else if (escapedClosed) {
    slice = slice.slice(0, (escapedClosed.index ?? 0) + escapedClosed[0].length);
  } else {
    return null;
  }
  const escapedBreaks = (slice.match(/\\n/g) ?? []).length;
  const realBreaks = (slice.match(/\n/g) ?? []).length;
  if (escapedBreaks > realBreaks) {
    slice = slice
      .replace(/\\n/g, "\n")
      .replace(/\\r/g, "")
      .replace(/\\t/g, "\t")
      .replace(/\\"/g, '"')
      .replace(/\\\//g, "/")
      .replace(/\\\\/g, "\\");
  }
  if (!/<!doctype html/i.test(slice)) slice = `<!DOCTYPE html>\n${slice}`;
  if (!/<\/html>/i.test(slice)) return null;
  return slice.trim();
}

export function markdownSlideChunks(markdown: string) {
  const withoutFrontmatter = markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n*/, "");
  const chunks = withoutFrontmatter
    .split(/\n---\n/)
    .map((chunk) => chunk.trim())
    .filter(Boolean);
  return chunks.length > 0 ? chunks : [];
}

export function extractSlideSections(html: string) {
  const sections = [
    ...html.matchAll(
      /<section\b[^>]*class=["'][^"']*\bslide\b[^"']*["'][^>]*>[\s\S]*?<\/section>/gi,
    ),
  ].map((match) => match[0]);
  if (sections.length > 0) return sections;
  return [
    ...html.matchAll(
      /<div\b[^>]*class=["'][^"']*\bslide\b[^"']*["'][^>]*>[\s\S]*?<\/div>/gi,
    ),
  ].map((match) => match[0]);
}

export function htmlSlideCount(html: string) {
  const sections = extractSlideSections(html);
  if (sections.length > 0) return sections.length;
  return html.match(/class=["'][^"']*\bslide\b[^"']*["']/gi)?.length ?? 0;
}

export function slidesMarkdownFromRaw(raw: string) {
  try {
    const parsed = extractJsonObject(raw);
    const record = asRecord(parsed);
    const slides = filesFromUnknown(record?.files)
      .find((file) => file.path === "slides.md")
      ?.content.trim();
    if (slides) return slides;
  } catch {
    const match = raw.match(
      /"path"\s*:\s*"slides\.md"\s*,\s*"content"\s*:\s*"((?:\\.|[^"\\])*)"/,
    );
    if (!match?.[1]) return null;
    try {
      const slides = JSON.parse(`"${match[1]}"`) as string;
      return slides.trim() || null;
    } catch {
      return null;
    }
  }
  return null;
}

export function deckIsComplete(raw: string) {
  const html = extractHtmlDocument(raw);
  if (!html) return false;
  const slides = slidesMarkdownFromRaw(raw);
  const expected = slides ? markdownSlideChunks(slides).length : 0;
  const actual = htmlSlideCount(html);
  if (expected <= 1) return actual >= 1;
  return actual >= expected;
}

export function joinModelContinuation(previous: string, next: string) {
  const addition = next.trim();
  if (!addition) return previous;
  const addedHtml = extractHtmlDocument(addition);
  const previousHtml = extractHtmlDocument(previous);
  if (
    addedHtml &&
    deckIsComplete(addition) &&
    htmlSlideCount(addedHtml) >= htmlSlideCount(previousHtml ?? "")
  ) {
    return addition;
  }
  const max = Math.min(previous.length, addition.length, 2_000);
  let overlap = 0;
  for (let size = max; size >= 40; size -= 1) {
    if (previous.slice(-size) === addition.slice(0, size)) {
      overlap = size;
      break;
    }
  }
  return overlap > 0 ? previous + addition.slice(overlap) : `${previous}${addition}`;
}

export function deckFromSections(title: string, slides: string, sections: string[]) {
  const shell = slidesToHtml(slides || `# ${title}`, title);
  const body = sections
    .map((section, index) => {
      if (index === 0) {
        return section.includes('class="slide is-active"')
          ? section
          : section.replace('class="slide"', 'class="slide is-active"');
      }
      return section.replace('class="slide is-active"', 'class="slide"');
    })
    .join("\n");
  if (/<main>[\s\S]*?<\/main>/.test(shell)) {
    return shell.replace(/<main>[\s\S]*?<\/main>/, `<main>${body}</main>`);
  }
  return shell;
}

export function mergeDeckHtml(previousHtml: string, nextHtml: string, slides: string) {
  if (!previousHtml.trim()) return nextHtml;
  if (!nextHtml.trim()) return previousHtml;
  const expected = markdownSlideChunks(slides).length;
  const nextSections = extractSlideSections(nextHtml);
  const previousSections = extractSlideSections(previousHtml);
  const nextClosed = Boolean(extractHtmlDocument(nextHtml));
  if (nextClosed && nextSections.length >= Math.max(expected, previousSections.length)) {
    return nextHtml;
  }
  const total = expected > 0 ? expected : Math.max(previousSections.length, nextSections.length);
  const merged = Array.from({ length: total }, (_, index) => {
    return nextSections[index] || previousSections[index] || "";
  }).filter(Boolean);
  if (merged.length === 0) return nextClosed ? nextHtml : previousHtml;
  if (nextClosed && nextSections.length >= expected && expected > 0 && merged.length === nextSections.length) {
    return nextHtml;
  }
  const title =
    slides.match(/^#{1,3}\s+(.+)$/m)?.[1]?.trim() ||
    nextHtml.match(/<title>([\s\S]*?)<\/title>/i)?.[1]?.replace(/<[^>]+>/g, "").trim() ||
    "Presentation";
  return deckFromSections(title, slides || `# ${title}`, merged);
}

function slidesFromHtml(html: string, title: string) {
  const headings = [...html.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi)]
    .map((match) => match[1]?.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim() ?? "")
    .filter(Boolean)
    .slice(0, 12);
  if (headings.length === 0) return `# ${title}\n`;
  return `${headings
    .map((heading, index) => `${index === 0 ? "# " : "## "}${heading}`)
    .join("\n\n---\n\n")}\n`;
}

export function presentationPackageFromReply(input: {
  raw: string;
  title?: string;
  platform?: PluginMakerPlatform;
  priorFiles?: PluginMakerFile[];
  loose?: boolean;
}) {
  const html = extractHtmlDocument(input.raw);
  const deck = /class=["'][^"']*slide|<\s*section\b|data-slide/i.test(html ?? "");
  if (!html || (!deck && !input.loose)) return null;
  const title = (
    input.title?.trim() ||
    html.match(/<title>([\s\S]*?)<\/title>/i)?.[1]?.replace(/<[^>]+>/g, "").trim() ||
    "Presentation"
  ).slice(0, 160);
  const priorSlides = input.priorFiles?.find((file) => file.path === "slides.md")?.content.trim() ?? "";
  const priorHtml = input.priorFiles?.find((file) => file.path === "presentation.html")?.content ?? "";
  const slides = priorSlides || slidesFromHtml(html, title);
  const files = [
    ...(input.priorFiles ?? []).filter(
      (file) => file.path !== "presentation.html" && file.path !== "slides.md",
    ),
    { path: "slides.md", content: slides },
    { path: "presentation.html", content: mergeDeckHtml(priorHtml, html, slides) },
  ];
  try {
    return preparePackage({
      kind: "presentation",
      platform: input.platform ?? "generic",
      title,
      files,
    });
  } catch {
    return null;
  }
}

export function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = (fenced?.[1] ?? trimmed).trim();
  try {
    return JSON.parse(body);
  } catch {
    const start = body.indexOf("{");
    const end = body.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(body.slice(start, end + 1));
    }
    throw new DomainError(
      "plugin_maker_parse",
      "The model did not return a package.",
    );
  }
}

function asRecord(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function cleanPath(input: string) {
  const normalized = input.replaceAll("\\", "/").trim();
  if (!normalized || normalized.startsWith("/") || normalized.includes("\0")) {
    return null;
  }
  const parts = normalized.split("/").filter(Boolean);
  if (parts.length === 0 || parts.length > 16) return null;
  if (
    parts.some(
      (part) =>
        part === "." ||
        part === ".." ||
        part !== part.trim() ||
        !/^[A-Za-z0-9._@+-]+$/.test(part),
    )
  ) {
    return null;
  }
  const allowedDotDirs = new Set([".claude-plugin", ".codex", ".codex-plugin"]);
  if (
    parts.some(
      (part, index) =>
        part.startsWith(".") &&
        !(index < parts.length - 1 && allowedDotDirs.has(part)),
    )
  ) {
    return null;
  }
  const fileName = parts.at(-1) ?? "";
  const extension = fileName.includes(".")
    ? (fileName.split(".").at(-1) ?? "").toLowerCase()
    : "";
  if (!ALLOWED_EXTENSIONS.has(extension)) return null;
  return parts.join("/");
}

function filesFromUnknown(value: unknown): PluginMakerFile[] {
  if (Array.isArray(value)) {
    return value.flatMap((entry) => {
      const record = asRecord(entry);
      if (!record) return [];
      const path = typeof record.path === "string" ? record.path : "";
      const content = typeof record.content === "string" ? record.content : "";
      return [{ path, content }];
    });
  }
  const record = asRecord(value);
  if (!record) return [];
  return Object.entries(record).flatMap(([path, content]) =>
    typeof content === "string" ? [{ path, content }] : [],
  );
}

function skillNameForPath(path: string, packageSlug: string) {
  const parts = path.split("/");
  const parent = parts.length >= 2 ? parts.at(-2) : "";
  if (parent && parent !== "skills" && !parent.startsWith(".")) {
    return slugifyPackageName(parent);
  }
  return packageSlug;
}

function withSkillFrontmatter(content: string, name: string) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) {
    const body = content.trim();
    return `---\nname: ${name}\ndescription: "Use this skill when the request matches its scenario."\n---\n\n${body}\n`;
  }
  let frontmatter = match[1];
  if (/^name:.*$/m.test(frontmatter)) {
    frontmatter = frontmatter.replace(/^name:.*$/m, `name: ${name}`);
  } else {
    frontmatter = `name: ${name}\n${frontmatter}`;
  }
  if (!/^description:\s*\S/m.test(frontmatter)) {
    frontmatter = `${frontmatter.trim()}\ndescription: "Use this skill when the request matches its scenario."`;
  }
  return `---\n${frontmatter.trim()}\n---\n${content.slice(match[0].length).replace(/^\n/, "")}`;
}

function yamlQuote(value: string) {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

export function stampSkillName(files: PluginMakerFile[], skillName: string) {
  const name = skillName.trim().replace(/[\r\n]+/g, " ").slice(0, 80);
  const skills = files.filter(
    (file) => file.path === "SKILL.md" || file.path.endsWith("/SKILL.md"),
  );
  if (!name || skills.length !== 1) return files;
  const quoted = yamlQuote(name);
  return files.map((file) => {
    if (file.path !== "SKILL.md" && !file.path.endsWith("/SKILL.md")) return file;
    return { ...file, content: withSkillNameLine(file.content, quoted) };
  });
}

function withSkillNameLine(content: string, quotedName: string) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) {
    const body = content.trim();
    return `---\nname: ${quotedName}\n---\n\n${body}\n`;
  }
  let frontmatter = match[1];
  if (/^name:.*$/m.test(frontmatter)) {
    frontmatter = frontmatter.replace(/^name:.*$/m, `name: ${quotedName}`);
  } else {
    frontmatter = `name: ${quotedName}\n${frontmatter.trim()}`;
  }
  return `---\n${frontmatter.trim()}\n---\n${content.slice(match[0].length).replace(/^\n/, "")}`;
}

function withPluginName(content: string, slug: string) {
  try {
    const parsed = JSON.parse(content) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return content;
    }
    parsed.name = slug;
    if (typeof parsed.description !== "string" || !parsed.description.trim()) {
      parsed.description = "Generated plugin package.";
    }
    if (typeof parsed.version !== "string" || !parsed.version.trim()) {
      parsed.version = "0.1.0";
    }
    return `${JSON.stringify(parsed, null, 2)}\n`;
  } catch {
    return content;
  }
}

function readmeFor(kind: PluginMakerKind, platform: PluginMakerPlatform, slug: string) {
  const skillInstall = [
    `Claude: \`.claude/skills/${slug}/\` or \`~/.claude/skills/${slug}/\``,
    `Codex / GPT: \`~/.codex/skills/${slug}/\` or \`.codex/skills/${slug}/\``,
    `Cursor: \`.cursor/skills/${slug}/\` or \`.agents/skills/${slug}/\``,
  ];
  if (kind === "presentation") {
    return [
      `# ${slug}`,
      "",
      "Open `presentation.html` in a browser. That file is the animated deck. Arrow keys move between slides.",
      "",
      "`slides.md` is a Marp deck. The Marp extension for VS Code, or the Marp CLI, can export it to PDF or PowerPoint.",
      "",
    ].join("\n");
  }
  if (kind === "plugin" && platform === "claude") {
    return [
      `# ${slug}`,
      "",
      "This is a Claude Code plugin. The folder must keep `.claude-plugin/plugin.json` at its root.",
      "",
      "Install the folder with Claude Code's plugin loader, or copy it into the local plugins directory Claude Code watches.",
      "",
      ...skillInstall.map((line) => `- ${line}`),
      "",
    ].join("\n");
  }
  if (kind === "plugin" && platform === "gpt") {
    return [
      `# ${slug}`,
      "",
      "Codex reads `SKILL.md` from this folder. Custom GPTs use the text files under `custom-gpt/`.",
      "",
      `- Install the skill at \`~/.codex/skills/${slug}/\`.`,
      "- Paste `custom-gpt/instructions.md` into a Custom GPT's Instructions field.",
      "- Use the lines in `custom-gpt/conversation-starters.md` as conversation starters.",
      "",
    ].join("\n");
  }
  return [`# ${slug}`, "", "Install this folder in the tool you want to use:", "", ...skillInstall.map((line) => `- ${line}`), ""].join(
    "\n",
  );
}

function isAuthoredDeck(html: string) {
  return /<!doctype html|<html[\s>]/i.test(html);
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function inlineMarkdown(value: string) {
  return escapeHtml(value).replace(
    /\*\*(.+?)\*\*/g,
    "<strong>$1</strong>",
  );
}

export function slidesToHtml(markdown: string, title: string) {
  const withoutFrontmatter = markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n*/, "");
  const chunks = withoutFrontmatter
    .split(/\n---\n/)
    .map((chunk) => chunk.trim())
    .filter(Boolean);
  const slides = (chunks.length > 0 ? chunks : [title]).map((chunk) => {
    const lines = chunk.split("\n");
    const blocks: string[] = [];
    let list: string[] = [];
    const flushList = () => {
      if (list.length === 0) return;
      blocks.push(`<ul>${list.join("")}</ul>`);
      list = [];
    };
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) {
        flushList();
        continue;
      }
      if (trimmed.startsWith("- ")) {
        list.push(`<li>${inlineMarkdown(trimmed.slice(2))}</li>`);
        continue;
      }
      flushList();
      if (trimmed.startsWith("# ")) {
        blocks.push(`<h1>${inlineMarkdown(trimmed.slice(2))}</h1>`);
      } else if (trimmed.startsWith("## ")) {
        blocks.push(`<h2>${inlineMarkdown(trimmed.slice(3))}</h2>`);
      } else if (trimmed.startsWith("### ")) {
        blocks.push(`<h3>${inlineMarkdown(trimmed.slice(4))}</h3>`);
      } else {
        blocks.push(`<p>${inlineMarkdown(trimmed)}</p>`);
      }
    }
    flushList();
    return `<section class="slide">${blocks.join("\n")}${contentMotif(chunk)}</section>`;
  });

    const deck = slides
      .map((slide, index) =>
        slide.replace('class="slide"', `class="slide${index === 0 ? " is-active" : ""}"`),
      )
      .join("\n");

  return withPresentationNavigation(withPersianType(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Georgia, "Times New Roman", serif; background: #111; color: #1a1a1a; }
    main { height: 100vh; overflow: hidden; }
    .slide { display: none; position: relative; min-height: 100vh; flex-direction: column; justify-content: center; gap: 0.75rem; padding: 8vh 12vw 12vh; background: #f7f4ee; }
    .slide:nth-child(even) { background: #fff; }
    .slide.is-active { display: flex; animation: rise 0.55s ease; }
    h1 { font-size: clamp(2.4rem, 6vw, 4.5rem); line-height: 1.05; margin: 0; }
    h2 { font-size: clamp(1.8rem, 4vw, 3rem); margin: 0; }
    h3 { font-size: 1.4rem; margin: 0; }
    p, li { font-family: "Segoe UI", sans-serif; font-size: clamp(1.05rem, 2vw, 1.35rem); line-height: 1.45; }
    ul { margin: 0; padding-left: 1.2rem; }
    .motif { position: absolute; left: 8vw; right: 8vw; bottom: 6vh; width: 84vw; height: 22vh; }
    .motif .draw { fill: none; stroke: var(--logo-ink, #1a1a1a); stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 900; stroke-dashoffset: 900; }
    .motif .draw.user { stroke: var(--user-color, var(--logo-accent, #1a1a1a)); }
    .motif .draw.accent { stroke: var(--logo-accent, #1a1a1a); }
    .slide.is-active .motif .draw { animation: draw 1.2s ease forwards; }
    .slide.is-active .motif .draw.user { animation-delay: 0.18s; }
    .slide.is-active .motif .draw.accent { animation-delay: 0.36s; }
    .nav { position: fixed; right: 1.25rem; bottom: 1.25rem; display: flex; gap: 0.5rem; }
    .nav button { width: 2.4rem; height: 2.4rem; border: 0; border-radius: 999px; background: #111; color: #fff; font-size: 1.1rem; cursor: pointer; }
    @keyframes rise { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: none; } }
    @keyframes draw { to { stroke-dashoffset: 0; } }
  </style>
</head>
<body>
  <main>${deck}</main>
  <div class="nav">
    <button type="button" data-prev aria-label="Previous slide">←</button>
    <button type="button" data-next aria-label="Next slide">→</button>
  </div>
  <script>
    (() => {
      const slides = [...document.querySelectorAll(".slide")];
      let index = 0;
      const show = (next) => {
        if (slides.length === 0) return;
        index = (next + slides.length) % slides.length;
        slides.forEach((slide, item) => {
          const active = item === index;
          slide.classList.toggle("is-active", active);
          if (!active) return;
          slide.querySelectorAll(".draw").forEach((line) => {
            line.style.animation = "none";
            void line.offsetWidth;
            line.style.animation = "";
          });
        });
      };
      document.addEventListener("keydown", (event) => {
        if (event.key === "ArrowRight" || event.key === "ArrowDown" || event.key === " ") {
          event.preventDefault();
          show(index + 1);
        } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
          event.preventDefault();
          show(index - 1);
        }
      });
      document.querySelector("[data-next]")?.addEventListener("click", () => show(index + 1));
      document.querySelector("[data-prev]")?.addEventListener("click", () => show(index - 1));
      show(0);
    })();
  </script>
</body>
</html>
`));
}

const PERSIAN_FACE = `@font-face{font-family:"Vazirmatn";src:url(data:font/woff2;base64,${VAZIRMATN_WOFF2}) format("woff2");font-weight:400;font-style:normal;font-display:swap;}html[dir="rtl"] body,html[dir="rtl"] h1,html[dir="rtl"] h2,html[dir="rtl"] h3,html[dir="rtl"] p,html[dir="rtl"] li,html[dir="rtl"] button{font-family:Vazirmatn,Tahoma,"Noto Naskh Arabic",sans-serif;}`;

export function withPersianType(html: string) {
  if (!/[\u0600-\u06FF]/.test(html)) return html;
  let next = html;
  if (!/\sdir=/i.test(next) && /<html\b/i.test(next)) {
    next = next.replace(/<html\b[^>]*>/i, '<html dir="rtl" lang="fa">');
  }
  if (next.includes("data:font/woff2;base64,")) return next;
  const style = `<style>${PERSIAN_FACE}</style>`;
  return next.includes("</head>") ? next.replace("</head>", `${style}</head>`) : `${style}${next}`;
}

const PRESENTATION_NAVIGATION_STYLE = `<style id="presentation-navigation-contract">.nav{direction:ltr!important}.nav [data-prev]{order:-1!important}.nav [data-next]{order:1!important}</style>`;
const PRESENTATION_NAVIGATION_SCRIPT = `<script id="presentation-navigation-contract-script">(() => {
  const controls = () => ({
    previous: document.querySelector("[data-prev]"),
    next: document.querySelector("[data-next]"),
  });
  const arrange = () => {
    const { previous, next } = controls();
    previous?.setAttribute("aria-label", "Previous slide");
    next?.setAttribute("aria-label", "Next slide");
    if (previous instanceof HTMLElement) previous.style.setProperty("order", "-1", "important");
    if (next instanceof HTMLElement) next.style.setProperty("order", "1", "important");
    if (previous?.parentElement && previous.parentElement === next?.parentElement) {
      previous.parentElement.style.setProperty("direction", "ltr", "important");
    }
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", arrange, { once: true });
  else arrange();
  document.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
    const { previous, next } = controls();
    const button = event.key === "ArrowRight" ? next : previous;
    if (!(button instanceof HTMLElement)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    button.click();
  }, true);
})();</script>`;

export function withPresentationNavigation(html: string) {
  let next = html
    .replace(/<style id="presentation-navigation-contract">[\s\S]*?<\/style>/gi, "")
    .replace(/<script id="presentation-navigation-contract-script">[\s\S]*?<\/script>/gi, "");
  next = next.includes("</head>")
    ? next.replace("</head>", `${PRESENTATION_NAVIGATION_STYLE}</head>`)
    : `${PRESENTATION_NAVIGATION_STYLE}${next}`;
  return next.includes("</body>")
    ? next.replace("</body>", `${PRESENTATION_NAVIGATION_SCRIPT}</body>`)
    : `${next}${PRESENTATION_NAVIGATION_SCRIPT}`;
}

function upsertFile(files: PluginMakerFile[], path: string, content: string) {
  const index = files.findIndex((file) => file.path === path);
  if (index === -1) files.push({ path, content });
  else files[index] = { path, content };
}

export type PreparedPackage = {
  title: string;
  slug: string;
  summary: string;
  files: PluginMakerFile[];
};

export function preparePackage(input: {
  kind: PluginMakerKind;
  platform: PluginMakerPlatform;
  title?: string;
  summary?: string;
  files: PluginMakerFile[];
}): PreparedPackage {
  const errors: string[] = [];
  const merged = new Map<string, string>();
  for (const file of input.files) {
    const path = cleanPath(file.path);
    if (!path) {
      errors.push(`Rejected file path "${file.path.slice(0, 80)}".`);
      continue;
    }
    if (file.content.includes("\0")) {
      errors.push(`${path} contains binary data.`);
      continue;
    }
    if (file.content.length > MAX_FILE_CHARS) {
      errors.push(`${path} is longer than ${MAX_FILE_CHARS} characters.`);
      continue;
    }
    merged.set(path, file.content.replace(/\r\n/g, "\n"));
  }

  const title = (input.title?.trim() || "Generated package").slice(0, 160);
  const slug = slugifyPackageName(title);
  const files = [...merged.entries()].map(([path, content]) => ({ path, content }));

  for (const file of files) {
    if (file.path.endsWith("/SKILL.md") || file.path === "SKILL.md") {
      file.content = withSkillFrontmatter(
        file.content,
        skillNameForPath(file.path, slug),
      );
    }
    if (
      file.path === "plugin.json" ||
      file.path === ".claude-plugin/plugin.json"
    ) {
      file.content = withPluginName(file.content, slug);
    }
  }

  if (input.kind === "presentation") {
    const slides = files.find((file) => file.path === "slides.md")?.content ?? "";
    const html = files.find((file) => file.path === "presentation.html")?.content ?? "";
    if (slides.trim() && !isAuthoredDeck(html)) {
      upsertFile(files, "presentation.html", slidesToHtml(slides, title));
    }
    const deck = files.find((file) => file.path === "presentation.html");
    if (deck) deck.content = withPresentationNavigation(withPersianType(deck.content));
  }

  if (!files.some((file) => file.path === "README.md")) {
    upsertFile(files, "README.md", readmeFor(input.kind, input.platform, slug));
  }

  errors.push(...packageErrors(input.kind, input.platform, files));

  if (errors.length > 0) {
    throw new DomainError("plugin_maker_package", errors.slice(0, 6).join(" "));
  }

  return {
    title,
    slug,
    summary: (input.summary?.trim() || "").slice(0, 2000),
    files,
  };
}

function packageErrors(
  kind: PluginMakerKind,
  platform: PluginMakerPlatform,
  files: PluginMakerFile[],
) {
  const has = (path: string) =>
    files.some((file) => file.path === path && file.content.trim().length > 0);
  const errors: string[] = [];
  const hasSkillFile = files.some(
    (file) => file.path === "SKILL.md" || /(?:^|\/)skills\/[^/]+\/SKILL\.md$/.test(file.path),
  );
  const needsRootSkill =
    (kind === "skill" || (kind === "plugin" && platform !== "claude")) && !hasSkillFile;
  if (needsRootSkill && !has("SKILL.md")) {
    errors.push("The package needs a root SKILL.md.");
  }
  if ((kind === "skill" && platform === "gpt") || (kind === "plugin" && platform === "gpt")) {
    if (!has("agents/openai.yaml")) {
      errors.push("GPT packages need agents/openai.yaml.");
    }
  }
  if (kind === "plugin" && platform === "claude") {
    if (!files.some((file) => file.path.endsWith(".claude-plugin/plugin.json"))) {
      errors.push("Claude plugins need .claude-plugin/plugin.json.");
    }
    if (!files.some((file) => /(?:^|\/)skills\/[^/]+\/SKILL\.md$/.test(file.path))) {
      errors.push("Claude plugins need skills/<name>/SKILL.md.");
    }
  }
  if (kind === "plugin" && platform === "gpt" && !has("custom-gpt/instructions.md")) {
    errors.push("GPT plugins need custom-gpt/instructions.md.");
  }
  if (kind === "plugin" && platform === "generic" && !has("plugin.json")) {
    errors.push("Generic plugins need plugin.json.");
  }
  if (kind === "presentation" && !has("slides.md")) {
    errors.push("Presentations need slides.md.");
  }
  for (const file of files) {
    if (!file.path.endsWith("plugin.json")) continue;
    try {
      const parsed = JSON.parse(file.content) as { name?: unknown };
      if (typeof parsed.name !== "string" || !parsed.name.trim()) {
        errors.push(`${file.path} needs a name.`);
      }
    } catch {
      errors.push(`${file.path} is not valid JSON.`);
    }
  }
  return errors;
}

function pathEndsWith(paths: readonly string[], suffix: string) {
  return paths.some((path) => path === suffix || path.endsWith(`/${suffix}`));
}

export function inferUploadedTarget(paths: readonly string[]): {
  kind: PluginMakerKind;
  platform: PluginMakerPlatform;
} {
  if (pathEndsWith(paths, "slides.md")) return { kind: "presentation", platform: "generic" };
  if (pathEndsWith(paths, ".claude-plugin/plugin.json")) return { kind: "plugin", platform: "claude" };
  if (pathEndsWith(paths, "custom-gpt/instructions.md")) return { kind: "plugin", platform: "gpt" };
  const skillCount = paths.filter((path) => path === "SKILL.md" || path.endsWith("/SKILL.md")).length;
  if (pathEndsWith(paths, "agents/openai.yaml") && skillCount <= 1 && !pathEndsWith(paths, "plugin.json")) {
    return { kind: "skill", platform: "gpt" };
  }
  if (pathEndsWith(paths, "plugin.json") || skillCount > 1) {
    return { kind: "plugin", platform: "generic" };
  }
  return { kind: "skill", platform: "generic" };
}

function textRank(path: string) {
  const base = path.split("/").at(-1) ?? path;
  if (base === "SKILL.md") return 0;
  if (base === "plugin.json") return 1;
  if (path === "agents/openai.yaml") return 2;
  if (path.startsWith("commands/")) return 3;
  if (path === "slides.md" || path === "README.md" || path === "speaker-notes.md") return 4;
  if (path.startsWith("references/") || path.includes("/references/")) return 5;
  return 6;
}

export function fitPackageFiles(files: PluginMakerFile[]) {
  const ranked = [...files].sort(
    (left, right) => textRank(left.path) - textRank(right.path) || left.path.localeCompare(right.path),
  );
  const kept: PluginMakerFile[] = [];
  const omitted: string[] = [];
  for (const file of ranked) {
    let content = file.content;
    if (content.length > MAX_FILE_CHARS) {
      if (textRank(file.path) > 0) {
        omitted.push(file.path);
        continue;
      }
      content = content.slice(0, MAX_FILE_CHARS);
      omitted.push(`${file.path} (shortened)`);
    }
    kept.push({ path: file.path, content });
  }
  return { kept, omitted };
}

export function stripZipWrapper(files: PluginMakerFile[]) {
  const roots = new Set(files.map((file) => file.path.split("/")[0]).filter(Boolean));
  if (roots.size !== 1) return files;
  const root = [...roots][0];
  if (!root || root.startsWith(".")) return files;
  const stripped = files
    .map((file) => ({
      ...file,
      path: file.path.slice(root.length + 1),
    }))
    .filter((file) => file.path.length > 0);
  const paths = stripped.map((file) => file.path);
  const wrapped =
    paths.includes("SKILL.md") ||
    paths.includes("slides.md") ||
    paths.includes("plugin.json") ||
    paths.includes(".claude-plugin/plugin.json");
  return wrapped ? stripped : files;
}

const BARE_PACKAGE_REQUEST =
  /^(?:(?:please|hey|hi|hello)\s+)?(?:i\s+)?(?:want|wanna|need|would like|make|build|create|write|generate|gimme|give me)?\s*(?:me\s+)?(?:a|an|the|some)?\s*(?:new\s+)?(?:claude|gpt|chatgpt|cursor|openai|generic)?\s*(?:skill|plugin|presentation|slides|slide deck|deck)s?(?:\s+please)?$/i;

const PACKAGE_SUBJECT =
  /skill|plugin|presentation|slides|deck|اسکیل|مهارت|پلاگین|افزونه|ارائه/;
const PACKAGE_SPECIFIC =
  /\b(?:for|about|that|which|with|reviews|writes)\b|برای|که |راجع|درباره/;

export function isRtlText(text: string) {
  const rtl = (text.match(/[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/g) ?? []).length;
  const ltr = (text.match(/[a-zA-Z]/g) ?? []).length;
  return rtl > 0 && rtl * 3 >= ltr;
}

export function normalizeMakerText(text: string) {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isBarePackageRequest(text: string) {
  const normalized = normalizeMakerText(text);
  if (BARE_PACKAGE_REQUEST.test(normalized)) return true;
  const words = normalized.split(" ").filter(Boolean);
  if (words.length === 0 || words.length > 8) return false;
  if (!PACKAGE_SUBJECT.test(normalized)) return false;
  return !PACKAGE_SPECIFIC.test(normalized);
}

export const PRESENTATION_REQUEST_PREFIX =
  "Make a presentation. Put the logo on every slide. Draw the strokes, shapes, and motion in the logo colors and from the logo picture. If the words are Persian, write the deck right to left in Vazirmatn.";

const CONFIRM_ASK =
  /(?:\b(?:should|shall|can|may)\s+i\b|\b(?:want|ready)\s+(?:me\s+)?to\b|\bdo you want me to\b)[^.?\n]{0,48}\b(?:generate|write|create|build|make)\b|\bgenerate it now\b|(?:بسازم|می\u200c?سازم|می‌سازم|ميسازم|تولید(?:ش)?\s*کنم|بنویسم|ایجاد(?:ش)?\s*کنم|درست(?:ش)?\s*کنم)/i;

const YES_LEAD =
  /^(?:yes|yep|yeah|yup|sure|ok|okay|confirm|please|go ahead|generate|do it|write it|create it|make it|build it|بله|آره|اره|باشه|باش|درسته|حتما|حله|اوکی|اوکیه|تایید|تأیید|بساز|بسازش|بنویس|تولید کن|انجام بده)(?=$|\s)/i;

const YES_TOKEN =
  /^(?:yes|yep|yeah|yup|sure|ok|okay|confirm|please|go|ahead|generate|do|it|write|create|make|build|now|the|package|skill|plugin|بله|آره|اره|باشه|باش|درسته|حتما|حله|اوکی|اوکیه|تایید|تأیید|بساز|بسازش|بنویس|تولید|کن|لطفا|انجام|بده|همین|الان|شد|میکنم|می|کنم)$/i;

function stripMakerPreamble(text: string) {
  let next = text.trim();
  if (next.startsWith(PRESENTATION_REQUEST_PREFIX)) {
    next = next.slice(PRESENTATION_REQUEST_PREFIX.length).trim();
  }
  return next.replace(/^(?:skill|presentation) name:[^\n]*\n*/i, "").trim();
}

function foldConfirmText(text: string) {
  const withoutAttach = stripMakerPreamble(text).replace(/\n+Attached\b[\s\S]*$/i, "");
  return normalizeMakerText(withoutAttach)
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[أإآ]/g, "ا")
    .replace(/\u200c/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function isGenerationConfirm(text: string) {
  const normalized = foldConfirmText(text);
  if (!normalized) return false;
  const words = normalized.split(" ").filter(Boolean);
  if (words.length > 8 || !YES_LEAD.test(normalized)) return false;
  return words.every((word) => YES_TOKEN.test(word));
}

export function replyClaimsBuilt(text: string) {
  return /ساختم|ساخته شد|(?:پرزنتیشن|ارائه|اسلاید|deck|presentation).{0,80}آماده شد|this (?:skill|plugin|package|presentation|deck) is ready|i (?:built|made|wrote) (?:it|the|a)/i.test(
    text,
  );
}

/** Drop package JSON / HTML dumps so they never appear in the chat transcript. */
export function stripMakerPackagePayload(text: string) {
  let out = text.trim();
  if (!out) return "";
  out = out.replace(/```(?:json|html|htm)?\s*[\s\S]*?(?:```|$)/gi, "");
  out = out.replace(/\{\s*"kind"\s*:\s*"(?:skill|plugin|presentation)"[\s\S]*$/i, "");
  out = out.replace(/<!doctype html[\s\S]*$/i, "");
  out = out.replace(/<html\b[\s\S]*$/i, "");
  return out.replace(/\n{3,}/g, "\n\n").trim();
}

export const LOADED_PACKAGE_MARKER = "When asked to change it, return the full updated package";

const PACKAGE_CHANGE =
  /\b(?:update|change|edit|fix|revise|rewrite|add|remove|delete|rename|replace|include)\b|(?:تغییر|عوض|ویرایش|اصلاح|اضافه|حذف|آپدیت|جایگزین)/i;

export function messagesHavePackage(messages: { content: string }[]) {
  return messages.some((message) => message.content.includes(LOADED_PACKAGE_MARKER));
}

export function retainPackageContext<T extends { content: string }>(messages: T[], limit = 16) {
  const recent = messages.slice(-limit);
  if (recent.some((message) => message.content.includes(LOADED_PACKAGE_MARKER))) return recent;
  const loaded = [...messages].reverse().find((message) => message.content.includes(LOADED_PACKAGE_MARKER));
  if (!loaded) return recent;
  return [loaded, ...recent.slice(1)];
}

export function asksForPackageChange(text: string) {
  const spoken = text.replace(/\n+Attached\b[\s\S]*$/i, "").trim();
  return PACKAGE_CHANGE.test(spoken);
}

export function isFollowUpQuestion(text: string) {
  const spoken = text.replace(/\n+Attached\b[\s\S]*$/i, "").trim();
  if (!spoken) return false;
  if (/[?؟]\s*$/.test(spoken)) return true;
  return /^(?:what|who|why|how|when|where|which|can you|could you|do you|چی|چه|چرا|چطور|چگونه|کی|آیا)\b/i.test(
    spoken,
  );
}

const PACKAGE_ACK =
  /^(?:thanks|thank you|thx|ممنون|مرسی|متشکر)$/;

export function wantsPackageOutput(text: string) {
  if (isFollowUpQuestion(text)) return false;
  const spoken = foldConfirmText(text);
  if (!spoken || PACKAGE_ACK.test(spoken)) return false;
  return true;
}

export function packageIsDue(messages: { role: string; content: string }[]) {
  if (messagesHavePackage(messages)) {
    const latest = messages.at(-1);
    return latest?.role === "user" && wantsPackageOutput(latest.content);
  }
  const priorAssistants = messages
    .slice(0, -1)
    .filter((message) => message.role === "assistant");
  const lastAssistant = priorAssistants.at(-1)?.content ?? "";
  const latest = messages.at(-1)?.content ?? "";
  if (!isGenerationConfirm(latest)) return false;
  return CONFIRM_ASK.test(lastAssistant) || replyClaimsBuilt(lastAssistant);
}

const ENGLISH_QUESTIONS = [
  "Who is it for?",
  "What should it do, step by step?",
  "What must the finished work include?",
  "Which references, examples, or images should it use?",
];

const PERSIAN_QUESTIONS = [
  "این برای چه کسی است؟",
  "قدم به قدم چه کاری باید انجام بدهد؟",
  "خروجی نهایی باید چه چیزی را شامل شود؟",
  "چه مرجع، مثال، یا تصویری باید در آن باشد؟",
];

export function interviewQuestion(messages: { role: string; content: string }[]) {
  const priorAssistants = messages
    .slice(0, -1)
    .filter((message) => message.role === "assistant").length;
  const firstUser = messages.find((message) => message.role === "user")?.content ?? "";
  const persian = messages.some(
    (message) => message.role === "user" && isRtlText(message.content),
  );
  const questions = persian ? PERSIAN_QUESTIONS : ENGLISH_QUESTIONS;
  let index = priorAssistants;
  if (isBarePackageRequest(firstUser)) {
    if (priorAssistants === 0) {
      return persian
        ? "چه اسکیل، پلاگین، یا ارائه‌ای می‌خواهی؟"
        : "What skill, plugin, or presentation do you want?";
    }
    index = priorAssistants - 1;
  }
  if (index < questions.length) return questions[index] ?? questions[0];
  return persian ? "بسازمش؟" : "Should I generate it now?";
}

export function packageTranscript(input: {
  content: string;
  kind: PluginMakerKind;
  platform: PluginMakerPlatform;
  title: string;
  files: PluginMakerFile[];
  assets?: { path: string; mediaType: string }[];
}) {
  const ranked = [...input.files]
    .sort(
      (left, right) =>
        textRank(left.path) - textRank(right.path) || left.path.localeCompare(right.path),
    );
  const parts: string[] = [];
  let used = 0;
  for (const file of ranked) {
    if (file.path === "presentation.html") {
      parts.push(`## ${file.path}\n${file.content}`);
      continue;
    }
    const block = `## ${file.path}\n${file.content}`;
    if (used + block.length > 40_000) {
      parts.push(`## ${file.path}\n[file kept in the package, ${file.content.length} characters]`);
      continue;
    }
    parts.push(block);
    used += block.length;
  }
  const listedAssets = input.assets ?? [];
  const shownAssets = listedAssets.slice(0, 80);
  const hiddenAssets = listedAssets.length - shownAssets.length;
  const assetLines = [
    ...shownAssets.map((asset) => `- ${asset.path} (${asset.mediaType})`),
    hiddenAssets > 0 ? `- … and ${hiddenAssets} more files kept in the zip` : "",
  ]
    .filter(Boolean)
    .join("\n");
  const assets = assetLines
    ? `\n\nAssets and reference files kept in the zip. Use these paths when the user wants them. Do not inline their bytes.\n${assetLines}`
    : "";
  return `${input.content}\n\nCurrent ${input.platform} ${input.kind} "${input.title}". ${LOADED_PACKAGE_MARKER}, including the reference files.\n\n${parts.join("\n\n")}${assets}`;
}

export function splitMakerReply(raw: string) {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced?.[1] ?? (trimmed.startsWith("{") ? trimmed : "")).trim();
  if (!candidate) return { text: trimmed, packageRaw: null as string | null };
  try {
    const parsed = extractJsonObject(candidate);
    const record = asRecord(parsed);
    const files = record?.files;
    const hasFiles =
      Array.isArray(files) ||
      (Boolean(files) && typeof files === "object" && !Array.isArray(files));
    if (!record || !hasFiles) return { text: trimmed, packageRaw: null };
    const text = fenced ? trimmed.replace(fenced[0], "").trim() : "";
    return { text, packageRaw: candidate };
  } catch {
    return { text: trimmed, packageRaw: null };
  }
}

export function declaredPackageTarget(raw: string): {
  kind: PluginMakerKind;
  platform: PluginMakerPlatform;
} {
  try {
    const parsed = extractJsonObject(raw);
    const record = asRecord(parsed);
    const kind =
      record && typeof record.kind === "string" && isPluginMakerKind(record.kind)
        ? record.kind
        : "skill";
    const platform =
      record &&
      typeof record.platform === "string" &&
      isPluginMakerPlatform(record.platform)
        ? record.platform
        : "generic";
    return { kind, platform };
  } catch {
    return { kind: "skill", platform: "generic" };
  }
}

export function readLoadedPackage(messages: { content: string }[]) {
  const source = [...messages]
    .reverse()
    .find((message) => message.content.includes(LOADED_PACKAGE_MARKER));
  if (!source) return null;
  const header = source.content.match(
    /Current (claude|gpt|cursor|generic) (skill|plugin|presentation) "([\s\S]*?)"\. /,
  );
  if (!header || !isPluginMakerPlatform(header[1]) || !isPluginMakerKind(header[2])) {
    return null;
  }
  const after = source.content.split(LOADED_PACKAGE_MARKER)[1] ?? "";
  const marks = [...after.matchAll(/\n## ([^\n]+)\n/g)];
  const files: PluginMakerFile[] = [];
  for (let index = 0; index < marks.length; index += 1) {
    const path = marks[index]?.[1]?.trim() ?? "";
    const start = (marks[index]?.index ?? 0) + (marks[index]?.[0].length ?? 0);
    const end = index + 1 < marks.length ? marks[index + 1]?.index ?? after.length : after.length;
    let content = after.slice(start, end).replace(/\n+$/, "");
    const assetsAt = content.indexOf("\n\nAssets and reference files kept in the zip");
    if (assetsAt >= 0) content = content.slice(0, assetsAt).replace(/\n+$/, "");
    if (!path || content.startsWith("[file kept in the package")) continue;
    files.push({ path, content });
  }
  return {
    kind: header[2],
    platform: header[1],
    title: header[3] ?? "",
    files,
  };
}

export function mergeUpdatedFiles(previous: PluginMakerFile[], next: PluginMakerFile[]) {
  const incoming = next.filter((file) => file.path.trim() && file.content.trim());
  if (incoming.length === 0) return previous;
  let merged: PluginMakerFile[];
  if (previous.length === 0 || incoming.length >= previous.length) {
    merged = incoming;
  } else {
    const kept = new Map(previous.map((file) => [file.path, file.content]));
    for (const file of incoming) kept.set(file.path, file.content);
    merged = [...kept.entries()].map(([path, content]) => ({ path, content }));
  }
  const previousHtml = previous.find((file) => file.path === "presentation.html")?.content ?? "";
  const nextHtml = merged.find((file) => file.path === "presentation.html")?.content ?? "";
  if (!previousHtml) return merged;
  if (!nextHtml) {
    return [...merged, { path: "presentation.html", content: previousHtml }];
  }
  const slides =
    merged.find((file) => file.path === "slides.md")?.content ||
    previous.find((file) => file.path === "slides.md")?.content ||
    "";
  const html = mergeDeckHtml(previousHtml, nextHtml, slides);
  if (html === nextHtml) return merged;
  return merged.map((file) =>
    file.path === "presentation.html" ? { ...file, content: html } : file,
  );
}

export function packageFromModel(input: {
  kind: PluginMakerKind;
  platform: PluginMakerPlatform;
  requestedTitle?: string;
  raw: string;
  priorFiles?: PluginMakerFile[];
}) {
  let parsed: unknown;
  try {
    parsed = extractJsonObject(input.raw);
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new DomainError(
        "plugin_maker_parse",
        "The model did not return a package.",
      );
    }
    throw error;
  }
  const record = asRecord(parsed);
  if (!record) {
    throw new DomainError(
      "plugin_maker_parse",
      "The model did not return a package.",
    );
  }
  const modelTitle = typeof record.title === "string" ? record.title : "";
  const summary = typeof record.summary === "string" ? record.summary : "";
  return preparePackage({
    kind: input.kind,
    platform: input.platform,
    title: modelTitle.trim() || input.requestedTitle?.trim(),
    summary,
    files: mergeUpdatedFiles(input.priorFiles ?? [], filesFromUnknown(record.files)),
  });
}

export function assertBrief(brief: string) {
  const value = brief.trim();
  if (value.length < 20) {
    throw new DomainError(
      "plugin_maker_brief",
      "Describe the package in at least a few sentences.",
    );
  }
  if (value.length > MAX_BRIEF_CHARS) {
    throw new DomainError(
      "plugin_maker_brief",
      "The description is too long.",
    );
  }
  return value;
}

export function assertProviderChoice(providerId: string, env: ProviderEnv) {
  if (!isTextProviderId(providerId)) {
    throw new DomainError(
      "plugin_maker_provider",
      "Choose a provider that has an API key configured.",
    );
  }
  const available = configuredTextProviders(env).map((provider) => provider.id);
  if (!available.includes(providerId)) {
    throw new DomainError(
      "plugin_maker_provider",
      "That provider has no API key in the environment. OpenRouter is the default when OPENROUTER_API_KEY is set.",
    );
  }
  return providerId;
}
