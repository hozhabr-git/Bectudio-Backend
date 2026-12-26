import { packageIsDue, wantsPackageOutput } from "@/features/plugin-maker/schema";

const TRY_SKILL_CHARS = 60_000;

export function readyToGenerate(
  messages: Array<{ role: string; content: string }>,
  mode: "talk" | "picture" | "video",
  again = false,
) {
  if (mode === "talk") return false;
  if (packageIsDue(messages)) return true;
  if (!again) return false;
  const latest = messages.at(-1);
  return latest?.role === "user" && wantsPackageOutput(latest.content);
}

export function wantsWebSearch(text: string) {
  return /(?:\b(?:search|look up|google|browse the web|on the internet)\b)|جستجو|سرچ|اینترنت/i.test(
    text,
  );
}

export function isDocumentReply(text: string) {
  const trimmed = text.trim();
  if (trimmed.length < 180) return false;
  if (trimmed.endsWith("?")) return false;
  return true;
}

export function hideGenerationLines(text: string) {
  return text
    .split("\n")
    .filter((line) => !/^\s*(PROMPT|VIDEO)\s*:/i.test(line))
    .join("\n")
    .trim();
}

export function studioTryContract(agentKey: string) {
  if (agentKey === "IMAGE_GENERATOR") {
    return "When the picture is confirmed, end with one line that starts with PROMPT: and an English image description.";
  }
  if (agentKey === "VIDEO_GENERATOR") {
    return "When the video is confirmed, end with one line that starts with VIDEO: and an English video description.";
  }
  return "";
}

export function trySkillKey(path: string) {
  const slug = path
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `try-${slug || "plugin"}`.slice(0, 80);
}

export function composeTrySkillDocument(
  files: Array<{ path: string; content: string }>,
  skillPath: string,
) {
  const skill = files.find((file) => file.path === skillPath);
  if (!skill?.content.trim()) return "";
  const folder = skillPath.split("/").slice(0, -1).join("/");
  const references = files.filter((file) => {
    if (file.path === skillPath || !folder) return false;
    if (!file.path.startsWith(`${folder}/`)) return false;
    return /\.(md|txt)$/i.test(file.path);
  });
  let body = skill.content.trim();
  for (const reference of references) {
    const block = `\n\n# ${reference.path}\n${reference.content.trim()}`;
    if (body.length + block.length > TRY_SKILL_CHARS) break;
    body += block;
  }
  return body.slice(0, TRY_SKILL_CHARS);
}

export function tryExecutionPrompt(
  skillText: string,
  mode: "talk" | "picture" | "video",
) {
  const lines = [
    "You are executing this loaded skill. Read it before you reply.",
    "Ask one question at a time, only about a detail the skill still needs.",
    "If the user attaches an image, that image is the logo or reference. Do not ask for it again.",
    "Text read from an attachment is the contents of that file. Web search notes are public web results. Use them when they answer the request.",
    "Do not produce the finished picture, video, or deliverable in this reply.",
    "Do not write PROMPT: or VIDEO:.",
  ];
  if (mode === "talk") {
    lines.push("Stay in conversation. Do not ask to generate a picture or video.");
  } else {
    lines.push(
      mode === "video"
        ? "This session generates a video only after the user confirms."
        : "This session generates a picture only after the user confirms.",
    );
    lines.push(
      'When every required detail is known, ask whether to generate now. Use "Should I generate it now?" or, when the user writes Persian, "بسازمش؟".',
    );
  }
  lines.push("Reply in the user's language.", "", skillText.trim());
  return lines.join("\n");
}

export function mediaPromptInstruction(mode: "picture" | "video") {
  return mode === "video"
    ? "The user confirmed. Write only the English video prompt. No questions and no VIDEO: label."
    : "The user confirmed. Write only the English image prompt. No questions and no PROMPT: label.";
}

export function composePluginTalkDocument(
  files: Array<{ path: string; content: string }>,
  title: string,
) {
  const skills = files.filter(
    (file) => file.path === "SKILL.md" || file.path.endsWith("/SKILL.md"),
  );
  let body = `Plugin: ${title.trim() || "Uploaded plugin"}\nUse the skill in this package that matches the request.`;
  for (const skill of skills) {
    const block = `\n\n# ${skill.path}\n${skill.content.trim().slice(0, 4000)}`;
    if (body.length + block.length > TRY_SKILL_CHARS) {
      body += "\n\nMore skills stay in the package.";
      break;
    }
    body += block;
  }
  return body.slice(0, TRY_SKILL_CHARS);
}
