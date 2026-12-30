import "server-only";

import {
  buildPluginMakerPrompt,
  buildPluginMakerRepairPrompt,
  PLUGIN_MAKER_CHAT_PROMPT,
  PLUGIN_MAKER_JSON_PROMPT,
  PLUGIN_MAKER_SYSTEM_PROMPT,
} from "@/features/plugin-maker/prompt";
import { completePluginMakerText, currentProviderEnv } from "@/features/plugin-maker/providers";
import {
  assertBrief,
  assertProviderChoice,
  isPluginMakerKind,
  isPluginMakerPlatform,
  interviewQuestion,
  LOADED_PACKAGE_MARKER,
  deckFromSections,
  deckIsComplete,
  extractHtmlDocument,
  extractSlideSections,
  joinModelContinuation,
  markdownSlideChunks,
  packageFromModel,
  presentationPackageFromReply,
  readLoadedPackage,
  retainPackageContext,
  messagesHavePackage,
  packageIsDue,
  replyClaimsBuilt,
  resolveProviderModel,
  slidesMarkdownFromRaw,
  slidesToHtml,
  splitMakerReply,
  stripMakerPackagePayload,
  type PluginMakerKind,
  type PluginMakerPlatform,
  type PreparedPackage,
  type TextProviderId,
} from "@/features/plugin-maker/schema";
import { DomainError, isDomainError } from "@/lib/errors";
import { isTextModelId } from "@/lib/openrouter/models";

export type GeneratedPackage = PreparedPackage & {
  kind: PluginMakerKind;
  platform: PluginMakerPlatform;
  provider: TextProviderId;
  model: string;
  brief: string;
};

export async function generatePluginPackage(input: {
  kind: string;
  platform: string;
  providerId: string;
  brief: string;
  title?: string;
  model?: string;
}): Promise<GeneratedPackage> {
  if (!isPluginMakerKind(input.kind) || !isPluginMakerPlatform(input.platform)) {
    throw new DomainError(
      "plugin_maker_input",
      "Choose a skill, plugin, or presentation, and a platform.",
    );
  }
  const env = await currentProviderEnv(input.providerId);
  const providerId = assertProviderChoice(input.providerId, env);
  const brief = assertBrief(input.brief);
  const title = input.title?.trim().slice(0, 160) ?? "";
  const model = resolveProviderModel(providerId, env, input.model);
  const user = buildPluginMakerPrompt({
    kind: input.kind,
    platform: input.platform,
    brief,
    title,
  });

  const first = await completePluginMakerText({
    providerId,
    model,
    system: PLUGIN_MAKER_SYSTEM_PROMPT,
    user,
    env,
  });

  try {
    const prepared = packageFromModel({
      kind: input.kind,
      platform: input.platform,
      requestedTitle: title,
      raw: first,
    });
    return { ...prepared, kind: input.kind, platform: input.platform, provider: providerId, model, brief };
  } catch (error) {
    if (!isDomainError(error)) throw error;
    const repaired = await completePluginMakerText({
      providerId,
      model,
      system: PLUGIN_MAKER_SYSTEM_PROMPT,
      user: buildPluginMakerRepairPrompt({
        errors: error.message,
        previous: first,
      }),
      env,
    });
    const prepared = packageFromModel({
      kind: input.kind,
      platform: input.platform,
      requestedTitle: title,
      raw: repaired,
    });
    return { ...prepared, kind: input.kind, platform: input.platform, provider: providerId, model, brief };
  }
}

export type PluginMakerChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export async function replyToPluginMakerChat(input: {
  model: string;
  messages: PluginMakerChatMessage[];
}): Promise<{ reply: string; package: GeneratedPackage | null }> {
  const env = await currentProviderEnv();
  const providerId = assertProviderChoice("openrouter", env);
  if (!isTextModelId(input.model)) {
    throw new DomainError(
      "plugin_maker_model",
      "Choose Claude Opus, Claude Sonnet, or GPT.",
    );
  }
  const model = resolveProviderModel(providerId, env, input.model);
  const messages = cleanChatMessages(input.messages);
  const raw = await completePluginMakerText({
    providerId,
    model,
    system: PLUGIN_MAKER_CHAT_PROMPT,
    messages,
    env,
  });
  return finishChatReply({ raw, model, messages });
}

async function finishChatReply(input: {
  raw: string;
  model: string;
  messages: PluginMakerChatMessage[];
}) {
  let raw = input.raw;
  let split = splitMakerReply(raw);
  const loaded = messagesHavePackage(input.messages);
  const due = packageIsDue(input.messages) || (!loaded && replyClaimsBuilt(split.text));
  if (!due) {
    const cleaned = stripMakerPackagePayload(split.text);
    return {
      reply: cleaned || interviewQuestion(input.messages),
      package: null,
    };
  }
  if (wantsPresentation(input.messages) && !deckIsComplete(raw)) {
    raw = await completePresentationSource(raw, input);
    split = splitMakerReply(raw);
  }
  let packageRaw = split.packageRaw;
  let text = split.text;
  let source = raw;
  if (!packageRaw) {
    source = await completePluginMakerText({
      providerId: "openrouter",
      model: input.model,
      system: PLUGIN_MAKER_JSON_PROMPT,
      messages: [
        ...input.messages,
        { role: "assistant", content: raw.slice(0, 4_000) },
        {
          role: "user",
          content: loaded
            ? "Apply that instruction to the current package. One short sentence, then one json fence with the full updated package. Keep the current kind and platform, and keep every file they did not ask to remove. Do not ask another question."
            : "Confirmed. Generate the package now. One short sentence, then one json fence with the full package. Do not ask another question.",
        },
      ],
    });
    const forced = splitMakerReply(source);
    packageRaw = forced.packageRaw;
    if (!text.trim()) text = forced.text;
  }
  if (!packageRaw) {
    const saved = recoveredPresentation([raw, source], text, input);
    if (saved) return saved;
    if (loaded) {
      return {
        reply:
          (text || "The current package is unchanged. Ask for a smaller edit, or ask to add slide animation.").trim(),
        package: null,
      };
    }
    if (wantsPresentation(input.messages)) {
      return {
        reply: "The animated deck did not come back complete. Ask again to rebuild the presentation.",
        package: null,
      };
    }
    throw new DomainError(
      "plugin_maker_package",
      "The package could not be assembled. Say the platform and what it should do.",
    );
  }
  try {
    const prepared = packageReply(packageRaw, input.model, input.messages);
    return {
      reply: visibleReply(text, prepared),
      package: prepared,
    };
  } catch (error) {
    if (!isDomainError(error)) throw error;
    const savedEarly = recoveredPresentation([source, raw], text, input);
    if (savedEarly) return savedEarly;
    const repaired = await completePluginMakerText({
      providerId: "openrouter",
      model: input.model,
      system: PLUGIN_MAKER_JSON_PROMPT,
      messages: [
        ...input.messages,
        {
          role: "user",
          content: buildPluginMakerRepairPrompt({
            errors: error.message,
            previous: source,
          }),
        },
      ],
    });
    const next = splitMakerReply(repaired);
    if (!next.packageRaw) {
      const saved = recoveredPresentation([repaired, source, raw], text || next.text, input);
      if (saved) return saved;
      if (loaded) {
        return {
          reply: (text || next.text).trim() || "Tell me what to change.",
          package: null,
        };
      }
      if (wantsPresentation(input.messages)) {
        return {
          reply: "The animated deck did not come back complete. Ask again to rebuild the presentation.",
          package: null,
        };
      }
      throw new DomainError(
        "plugin_maker_package",
        "The package could not be assembled. Say the platform and what it should do.",
      );
    }
    try {
      const prepared = packageReply(next.packageRaw, input.model, input.messages);
      return {
        reply: visibleReply(text || next.text, prepared),
        package: prepared,
      };
    } catch (repairError) {
      const saved = recoveredPresentation([repaired, source, raw], text, input);
      if (saved) return saved;
      if (!isDomainError(repairError) || !loaded) throw repairError;
      return {
        reply: repairError.message,
        package: null,
      };
    }
  }
}

async function completePresentationSource(
  raw: string,
  input: { model: string; messages: PluginMakerChatMessage[] },
) {
  let text = raw;
  for (let attempt = 0; attempt < 2 && !deckIsComplete(text); attempt += 1) {
    const next = await completePluginMakerText({
      providerId: "openrouter",
      model: input.model,
      system: PLUGIN_MAKER_JSON_PROMPT,
      messages: [
        ...input.messages,
        { role: "assistant", content: text.slice(-16_000) },
        {
          role: "user",
          content:
            extractSlideSections(text).length > 0
              ? "The deck is missing slides. Return the full package again in one json fence. slides.md and presentation.html must include every slide, and presentation.html must end with </html>. Do not stop after the first slides."
              : `The reply was cut off. Continue from this exact ending with no repeat and no introduction:\n${text.slice(-1_200)}\nFinish every remaining slide and close presentation.html with </html>.`,
        },
      ],
    });
    const joined = joinModelContinuation(text, next);
    if (joined === text) break;
    text = joined;
  }
  if (deckIsComplete(text)) return text;
  return fillPresentation(text, input);
}

async function fillPresentation(
  raw: string,
  input: { model: string; messages: PluginMakerChatMessage[] },
) {
  let slides = slidesMarkdownFromRaw(raw);
  if (!slides) {
    const outline = await completePluginMakerText({
      providerId: "openrouter",
      model: input.model,
      system:
        "Write the full presentation outline as slides.md. Separate every slide with a line that contains only ---. Cover the whole request. No HTML and no JSON.",
      messages: input.messages,
    });
    slides = outline.includes("---") ? outline : slidesMarkdownFromRaw(outline);
  }
  const chunks = slides ? markdownSlideChunks(slides) : [];
  if (!slides || chunks.length === 0) return raw;
  const sections = extractSlideSections(extractHtmlDocument(raw) ?? raw);
  const missing = chunks.slice(sections.length);
  const written = [...sections];
  for (let index = 0; index < missing.length; index += 3) {
    const batch = missing.slice(index, index + 3);
    const produced = await completePluginMakerText({
      providerId: "openrouter",
      model: input.model,
      system:
        "Return only HTML slide sections. One <section class=\"slide\"> for each requested slide, with that slide's text and its own SVG path drawing. No document wrapper and no markdown.",
      user: batch
        .map(
          (chunk, batchIndex) =>
            `Slide ${written.length + batchIndex + 1} of ${chunks.length}:\n${chunk}`,
        )
        .join("\n\n"),
    });
    const found = extractSlideSections(produced);
    if (found.length >= batch.length) {
      written.push(...found.slice(0, batch.length));
      continue;
    }
    written.push(...found);
    for (const chunk of batch.slice(found.length)) {
      const fallback = extractSlideSections(slidesToHtml(chunk, "Slide"))[0];
      if (fallback) written.push(fallback);
    }
  }
  while (written.length < chunks.length) {
    const chunk = chunks[written.length] ?? "";
    const fallback = extractSlideSections(slidesToHtml(chunk, "Slide"))[0];
    if (!fallback) break;
    written.push(fallback);
  }
  const title =
    slides.match(/^#{1,3}\s+(.+)$/m)?.[1]?.trim() ||
    readLoadedPackage(input.messages)?.title ||
    "Presentation";
  const html = deckFromSections(title, slides, written);
  return JSON.stringify({
    kind: "presentation",
    platform: readLoadedPackage(input.messages)?.platform ?? "generic",
    title,
    summary: `${title} is ready.`,
    files: [
      { path: "slides.md", content: slides },
      { path: "presentation.html", content: html },
    ],
  });
}

function wantsPresentation(messages: PluginMakerChatMessage[]) {
  const loaded = readLoadedPackage(messages);
  if (loaded?.kind === "presentation") return true;
  return messages.some(
    (message) =>
      message.role === "user" &&
      /presentation|slides?|deck|ارائه|انیمیشن/i.test(message.content),
  );
}

function recoveredPresentation(
  texts: string[],
  replyText: string,
  input: { model: string; messages: PluginMakerChatMessage[] },
) {
  if (!wantsPresentation(input.messages)) return null;
  const loaded = readLoadedPackage(input.messages);
  for (const sourceText of texts) {
    const prepared = presentationPackageFromReply({
      raw: sourceText,
      title: loaded?.title,
      platform: loaded?.platform ?? "generic",
      priorFiles: loaded?.files,
      loose: true,
    });
    if (!prepared) continue;
    const brief =
      [...input.messages].reverse().find((message) => message.role === "user")?.content ??
      "Package requested in chat.";
    const pkg: GeneratedPackage = {
      ...prepared,
      kind: "presentation",
      platform: loaded?.platform ?? "generic",
      provider: "openrouter",
      model: input.model,
      brief: brief.slice(0, 12_000),
    };
    return { reply: visibleReply(replyText, pkg), package: pkg };
  }
  return null;
}

function visibleReply(text: string, prepared: GeneratedPackage | null) {
  const trimmed = stripMakerPackagePayload(text);
  if (trimmed) return trimmed;
  if (prepared) {
    if (prepared.kind === "presentation") {
      return prepared.summary || `${prepared.title} is ready. Download the HTML deck from the buttons below.`;
    }
    return prepared.summary || `${prepared.title} is ready to download.`;
  }
  return "Tell me what you want to make.";
}

function packageTarget(
  raw: string,
  loaded: { kind: PluginMakerKind; platform: PluginMakerPlatform } | null,
) {
  const record = jsonRecord(raw);
  const kind =
    record && typeof record.kind === "string" && isPluginMakerKind(record.kind)
      ? record.kind
      : loaded?.kind ?? "skill";
  const platform =
    record && typeof record.platform === "string" && isPluginMakerPlatform(record.platform)
      ? record.platform
      : loaded?.platform ?? "generic";
  return { kind, platform };
}

function jsonRecord(raw: string) {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = (fenced?.[1] ?? trimmed).trim();
  try {
    const parsed = JSON.parse(body) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as { kind?: unknown; platform?: unknown };
  } catch {
    return null;
  }
}

function packageReply(
  raw: string,
  model: string,
  messages: PluginMakerChatMessage[],
): GeneratedPackage {
  const loaded = readLoadedPackage(messages);
  const target = packageTarget(raw, loaded);
  const brief =
    [...messages].reverse().find((message) => message.role === "user")?.content ??
    "Package requested in chat.";
  const prepared = packageFromModel({
    kind: target.kind,
    platform: target.platform,
    requestedTitle: loaded?.title,
    raw,
    priorFiles: loaded?.files,
  });
  return {
    ...prepared,
    kind: target.kind,
    platform: target.platform,
    provider: "openrouter",
    model,
    brief: brief.slice(0, 12_000),
  };
}

function cleanChatMessages(messages: PluginMakerChatMessage[]) {
  if (!Array.isArray(messages)) {
    throw new DomainError("plugin_maker_input", "Send a message to continue.");
  }
  const cleaned = messages.flatMap((message) => {
    if (!message || (message.role !== "user" && message.role !== "assistant")) {
      return [];
    }
    const raw = message.content?.trim() ?? "";
    const cap = raw.includes(LOADED_PACKAGE_MARKER) ? 120_000 : 8_000;
    const content = raw.slice(0, cap);
    return content ? [{ role: message.role, content }] : [];
  });
  const recent = retainPackageContext(cleaned);
  if (recent.length === 0 || recent.at(-1)?.role !== "user") {
    throw new DomainError("plugin_maker_input", "Send a message to continue.");
  }
  return recent;
}
