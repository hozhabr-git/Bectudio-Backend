import {
  CALENDAR_GRAPHIC_STYLE,
  calendarGraphicHtml,
} from "@/features/agents/runs/calendar-graphic";

export type AgentArtifactRail = "media" | "file" | "publication";

export const GENERATED_HISTORY_TITLE = "Generated History";

const DOCUMENT_HISTORY =
  /campaign|copy|social|calendar|identity|knowledge|scientific|visual[\s_-]*brief|brand[\s_-]*creative|orchestrat/i;

export function isDocumentHistorySection(value?: string | null) {
  const hay = value ?? "";
  if (
    /publication|IMAGE_GENERATOR|VIDEO_GENERATOR|VIDEO_DIRECTOR|image[\s_-]*generat|video[\s_-]*(?:generat|director)/i.test(
      hay,
    )
  ) {
    return false;
  }
  return DOCUMENT_HISTORY.test(hay);
}

export function sectionDocumentTitle(value?: string | null) {
  const hay = value ?? "";
  if (/calendar/i.test(hay)) return "Calendar";
  if (/copy/i.test(hay)) return "Copy";
  if (/social/i.test(hay)) return "Social";
  if (/identity/i.test(hay)) return "Identity";
  if (/knowledge/i.test(hay)) return "Knowledge";
  if (/scientific/i.test(hay)) return "Scientific clarity";
  if (/visual[\s_-]*brief/i.test(hay)) return "Visual brief";
  if (/orchestrat/i.test(hay)) return "Production";
  if (/brand[\s_-]*creative/i.test(hay)) return "Brand creative";
  return "Document";
}

export function agentArtifactRail({
  agentKey,
  vipSkillKey,
  skillRuntime,
}: {
  agentKey?: string | null;
  vipSkillKey?: string | null;
  skillRuntime?: string | null;
}): AgentArtifactRail | null {
  const hay = `${agentKey ?? ""} ${vipSkillKey ?? ""} ${skillRuntime ?? ""}`;
  if (/publication/i.test(hay)) return "publication";
  if (
    agentKey === "IMAGE_GENERATOR" ||
    agentKey === "VIDEO_GENERATOR" ||
    skillRuntime === "IMAGE_GENERATOR" ||
    skillRuntime === "VIDEO_GENERATOR" ||
    skillRuntime === "VIDEO_DIRECTOR" ||
    /VIDEO_DIRECTOR|video[\s_-]*director/i.test(hay)
  ) {
    return "media";
  }
  if (/campaign/i.test(hay) || isDocumentHistorySection(hay)) return "file";
  return null;
}

export function escapeArtifactHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function isPersianCampaignText(text: string) {
  const rtl = (
    text.match(
      /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g,
    ) ?? []
  ).length;
  const ltr = (text.match(/[a-zA-Z]/g) ?? []).length;
  return rtl > 0 && rtl * 3 >= ltr;
}

export function campaignTextLanguage(text: string): "fa" | "en" {
  return isPersianCampaignText(text) ? "fa" : "en";
}

const MARKDOWN_HEADING = /^(#{1,6})\s+(.+)$/;

function htmlParagraphs(text: string) {
  return text
    .trim()
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map(
      (part) =>
        `<p>${escapeArtifactHtml(part).replace(/\n/g, "<br>")}</p>`,
    )
    .join("");
}

/** Turn markdown #### titles into strong section headings with a hairline divider. */
export function campaignDocumentBodyHtml(text: string) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const parts: string[] = [];
  let paragraph: string[] = [];

  function flushParagraph() {
    const body = paragraph.join("\n").trim();
    paragraph = [];
    if (!body) return;
    parts.push(
      `<p>${escapeArtifactHtml(body).replace(/\n/g, "<br>")}</p>`,
    );
  }

  for (const rawLine of lines) {
    const heading = rawLine.trim().match(MARKDOWN_HEADING);
    if (heading) {
      flushParagraph();
      const title = escapeArtifactHtml(heading[2].trim());
      parts.push(
        `<section class="section"><h2 class="section-title">${title}</h2><hr class="section-rule" /></section>`,
      );
      continue;
    }
    if (!rawLine.trim() && paragraph.length > 0) {
      flushParagraph();
      continue;
    }
    if (rawLine.trim()) paragraph.push(rawLine);
  }
  flushParagraph();
  return parts.join("");
}

/** Viewed campaign file shell + card are solid white. */
export const CAMPAIGN_FILE_SHELL_BG = "#ffffff";
export const CAMPAIGN_FILE_CARD_BG = "#ffffff";

const CAMPAIGN_SHELL_OVERRIDE_STYLE = [
  "<style id=\"campaign-shell-override\">",
  `html,body{background:${CAMPAIGN_FILE_SHELL_BG}!important;background-color:${CAMPAIGN_FILE_SHELL_BG}!important}`,
  `main{background:${CAMPAIGN_FILE_CARD_BG}!important;background-color:${CAMPAIGN_FILE_CARD_BG}!important;border:1px solid rgba(15,15,20,0.08)!important;box-shadow:none!important}`,
  "</style>",
].join("");

/** Force white shell colors on stored HTML, including older blue-tinted files. */
export function campaignDocumentDisplayHtml(html: string) {
  const trimmed = html.trim();
  if (!trimmed) return trimmed;
  if (trimmed.includes('id="campaign-shell-override"')) {
    return trimmed.replace(
      /<style id="campaign-shell-override">[\s\S]*?<\/style>/i,
      CAMPAIGN_SHELL_OVERRIDE_STYLE,
    );
  }
  if (/<\/head>/i.test(trimmed)) {
    return trimmed.replace(/<\/head>/i, `${CAMPAIGN_SHELL_OVERRIDE_STYLE}</head>`);
  }
  return `${CAMPAIGN_SHELL_OVERRIDE_STYLE}${trimmed}`;
}

/** The name shown on a downloaded file card. */
export function downloadCardTitle(html: string) {
  const heading = html.match(/<h1>([^<]*)<\/h1>/i)?.[1]?.trim();
  if (heading) return heading;
  if (html.includes('data-content-calendar="1"')) return "تقویم محتوایی";
  return "Campaign";
}

export function isContentCalendarDocument(title?: string | null, text?: string) {
  if (/calendar|تقویم/i.test(title ?? "")) return true;
  return /^\s*#*\s*تقویم/m.test(text ?? "");
}

/** A model reply that is already an HTML document is the download. Prose is wrapped. */
export function asDownloadableHtml(
  text: string,
  title?: string,
  language?: "fa" | "en",
) {
  const raw = text.trim();
  if (/<!doctype html|<html[\s>]/i.test(raw)) return raw;
  return campaignDocumentHtml(raw, title, language);
}

export function campaignDocumentHtml(
  text: string,
  title?: string,
  language?: "fa" | "en",
) {
  const persian =
    language === "fa" || (language !== "en" && isPersianCampaignText(text));
  const calendar =
    isContentCalendarDocument(title, text) ? calendarGraphicHtml(text, persian) : "";
  const lang = persian ? "fa" : "en";
  const dir = persian ? "rtl" : "ltr";
  const named = title?.trim() ?? "";
  const heading =
    named && !/calendar|تقویم/i.test(named)
      ? named
      : calendar
        ? persian
          ? "تقویم محتوایی"
          : "Content calendar"
        : named || (persian ? "کمپین" : "Campaign");
  const align = persian ? "right" : "left";
  const font = persian
    ? "Tahoma,Arial,sans-serif"
    : "Georgia,'Times New Roman',serif";
  const width = calendar ? "980px" : "760px";
  return [
    "<!DOCTYPE html>",
    `<html lang="${lang}" dir="${dir}"><head><meta charset="utf-8">`,
    `<title>${escapeArtifactHtml(heading)}</title>`,
    "<style>",
    `*{box-sizing:border-box}`,
    `html,body{min-height:100%;background:${CAMPAIGN_FILE_SHELL_BG};background-color:${CAMPAIGN_FILE_SHELL_BG}}`,
    `body{margin:0;color:#15203a;font:17px/1.7 ${font};direction:${dir};text-align:${align};background:${CAMPAIGN_FILE_SHELL_BG};background-color:${CAMPAIGN_FILE_SHELL_BG}}`,
    `main{max-width:${width};margin:28px auto 48px;padding:36px 34px 44px;border:1px solid rgba(15,15,20,0.08);border-radius:28px;background:${CAMPAIGN_FILE_CARD_BG};background-color:${CAMPAIGN_FILE_CARD_BG}}`,
    `h1{font-size:30px;line-height:1.25;margin:0 0 28px;font-weight:700;letter-spacing:-0.02em;color:#0d1b3d;text-align:${align}}`,
    `p{margin:0 0 16px;white-space:normal;text-align:${align};color:#243152}`,
    `.section{margin:28px 0 18px}`,
    `.section-title{margin:0 0 10px;font-size:18px;line-height:1.35;font-weight:800;color:#001fbd;letter-spacing:-0.01em;text-align:${align}}`,
    `.section-rule{border:0;height:1px;margin:0 0 16px;background:linear-gradient(${dir === "rtl" ? "270deg" : "90deg"},rgba(0,31,189,0.45),rgba(0,31,189,0.08) 72%,transparent)}`,
    calendar ? CALENDAR_GRAPHIC_STYLE : "",
    "</style></head><body><main>",
    `<h1>${escapeArtifactHtml(heading)}</h1>`,
    calendar || campaignDocumentBodyHtml(text),
    "</main></body></html>",
  ].join("");
}

/** Publication text sits on top of the generated image. The markup is escaped. */
export function publicationOverlayHtml(text: string) {
  return htmlParagraphs(text.trim().slice(0, 1600));
}
