import {
  AUDIENCE_CHOICE_TOPIC,
  deliveredVisualPrompt,
  FORMAT_CHOICE_TOPIC,
} from "@/features/agents/skill-services/question-resolution";
import { textMentionsName } from "@/features/agents/skills/character-names";

export type KnownChoiceLists = {
  characters: string[];
  products: string[];
  sizes: string[];
  mediaTypes: string[];
};

const SECTION_KIND: Record<string, keyof KnownChoiceLists> = {
  characters: "characters",
  character: "characters",
  products: "products",
  product: "products",
  packaging: "products",
  sizes: "sizes",
  size: "sizes",
  "media types": "mediaTypes",
  "media type": "mediaTypes",
  media: "mediaTypes",
};

export function emptyChoiceLists(): KnownChoiceLists {
  return { characters: [], products: [], sizes: [], mediaTypes: [] };
}

function addNames(target: string[], line: string) {
  const body = line.replace(/^[-*•]\s*/, "").replace(/\([^)]*\)/g, " ");
  for (const part of body.split(/[,|،]/)) {
    const name = part.replace(/@/g, "").replace(/\s+/g, " ").trim();
    if (name.length < 2 || name.length > 48) continue;
    if (/^(characters|products|packaging|sizes|media|media types)$/i.test(name)) {
      continue;
    }
    const key = name.toLowerCase();
    if (target.some((item) => item.toLowerCase() === key)) continue;
    if (target.length >= 24) break;
    target.push(name);
  }
}

export function choiceListsFromRoster(text: string): KnownChoiceLists {
  const lists = emptyChoiceLists();
  let current: keyof KnownChoiceLists | null = null;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const header = line.match(
      /^(characters|character|products|product|packaging|sizes|size|media types|media type|media)\s*:\s*(.*)$/i,
    );
    if (header) {
      current = SECTION_KIND[header[1].toLowerCase()] ?? null;
      if (current && header[2]) addNames(lists[current], header[2]);
      continue;
    }
    if (current && /^[-*•@]/.test(line)) {
      addNames(lists[current], line);
      continue;
    }
    current = null;
  }
  return lists;
}

export function rosterListsForContext({
  skillFeed = "",
  brandRoster = "",
  isolated,
}: {
  skillFeed?: string;
  brandRoster?: string;
  isolated: boolean;
}) {
  const feeds = isolated ? [skillFeed] : [brandRoster];
  return mergeChoiceLists(feeds.filter(Boolean).map((feed) => choiceListsFromRoster(feed)));
}

export function mergeChoiceLists(groups: KnownChoiceLists[]): KnownChoiceLists {
  const merged = emptyChoiceLists();
  for (const group of groups) {
    for (const key of Object.keys(merged) as Array<keyof KnownChoiceLists>) {
      addNames(merged[key], group[key].join(" | "));
    }
  }
  return merged;
}

const GENERIC_CHOICE = new Set([
  "image",
  "video",
  "post",
  "story",
  "logo",
  "product",
  "products",
  "character",
  "characters",
  "size",
  "media",
]);

function choiceMentioned(line: string, name: string) {
  return textMentionsName(line, name);
}

function userChoseName(userText: string, name: string) {
  const key = name.trim().toLowerCase();
  return userText.split("\n").some((raw) => {
    const line = raw.trim();
    if (!line || line.length > 180 || !choiceMentioned(line, name)) return false;
    if (!GENERIC_CHOICE.has(key)) return true;
    return line
      .split(/[,|،]/)
      .some((part) => part.trim().toLowerCase() === key);
  });
}

const ROSTER_QUESTIONS: Array<{
  key: keyof KnownChoiceLists;
  en: string;
  fa: string;
}> = [
  {
    key: "characters",
    en: "Which characters should appear?",
    fa: "کدام شخصیت‌ها باشند؟",
  },
  {
    key: "products",
    en: "Which products should appear?",
    fa: "کدام محصول‌ها باشند؟",
  },
  { key: "sizes", en: "Which size should this be?", fa: "اندازه کدام باشد؟" },
  {
    key: "mediaTypes",
    en: "Which media type should this be?",
    fa: "نوع رسانه کدام باشد؟",
  },
];

export function unansweredRosterQuestion(userText: string, lists: KnownChoiceLists) {
  const persian = /[\u0600-\u06FF]/.test(userText);
  for (const topic of ROSTER_QUESTIONS) {
    const names = lists[topic.key];
    if (names.length < 2) continue;
    if (names.some((name) => userChoseName(userText, name))) continue;
    const ask = persian ? topic.fa : topic.en;
    if (topic.key === "products") {
      return `${ask}\nOPTIONS: ${names.join(" | ")}`;
    }
    return ask;
  }
  return "";
}

export function holdForRosterChoice(
  answer: string,
  userText: string,
  lists: KnownChoiceLists,
) {
  const question = unansweredRosterQuestion(userText, lists);
  if (!question || /^\s*SKILL\s*:/i.test(answer)) return answer;
  // Only intercept production replies. Do not replace an ordinary clarifying
  // answer with a later roster/product question — that shows unrelated options.
  if (
    deliveredVisualPrompt(answer) ||
    /(?:^|\n)\s*(?:SKILL_READ|PROMPT|VIDEO)\s*:/i.test(answer)
  ) {
    return question;
  }
  return answer;
}

const TIME_CHOICE_TOPIC =
  /time of day|زمان(?:\s*روز)?|چه زمانی از روز|کدام زمان|در (?:چه|کدام) (?:زمان|ساعت)|صبح یا بعدازظهر|morning or afternoon/i;

export function timeOfDayOptions(text: string) {
  return /[\u0600-\u06FF]/.test(text)
    ? ["صبح", "بعدازظهر", "عصر", "شب"]
    : ["Morning", "Afternoon", "Evening", "Night"];
}

export function audienceCategoryOptions(text: string) {
  return /[\u0600-\u06FF]/.test(text)
    ? [
        "پزشکان و متخصصان",
        "بیماران",
        "همراهان و مراقبان بیمار",
        "افراد سلامت‌محور و علاقه‌مند به تندرستی",
      ]
    : [
        "Doctors & Specialists",
        "Patients",
        "Patient Caregivers",
        "Healthy & Wellness Individuals",
      ];
}

export function formatPlatformOptions(text: string) {
  return /[\u0600-\u06FF]/.test(text)
    ? [
        "پست اینستاگرام",
        "استوری اینستاگرام",
        "کاور ریلز",
        "پست مربعی",
        "بنر افقی",
      ]
    : [
        "Instagram Post",
        "Instagram Story",
        "Reel Cover",
        "Square Post",
        "Landscape Banner",
      ];
}

function withOptionsLine(text: string, options: string[]) {
  const line = `OPTIONS: ${options.join(" | ")}`;
  if (/^\s*OPTIONS\s*:/im.test(text)) {
    return text.replace(/^\s*OPTIONS\s*:.*$/im, line).trim();
  }
  return `${text.trim()}\n${line}`;
}

export function attachKnownChoiceOptions(
  answer: string,
  lists: KnownChoiceLists,
) {
  const text = answer.trim();
  if (!text || deliveredVisualPrompt(text)) return text;
  if (!/[?؟]|(?:^|\n)\s*(?:QUESTION|سؤال)\s*:/i.test(text)) return text;
  if (TIME_CHOICE_TOPIC.test(text)) {
    return withOptionsLine(text, timeOfDayOptions(text));
  }
  if (AUDIENCE_CHOICE_TOPIC.test(text)) {
    if (/^\s*OPTIONS\s*:/im.test(text)) return text;
    return withOptionsLine(text, audienceCategoryOptions(text));
  }
  if (FORMAT_CHOICE_TOPIC.test(text)) {
    if (/^\s*OPTIONS\s*:/im.test(text)) return text;
    return withOptionsLine(text, formatPlatformOptions(text));
  }
  if (/^\s*OPTIONS\s*:/im.test(text)) return text;
  if (
    /which products?|what products?|کدام محصول|برای کدام محصول|محصول(?:‌ها|ها)?\s*(?:را|رو)?\s*(?:انتخاب|می‌خواه|میخواه)|packaging|بسته‌?بندی/i.test(
      text,
    ) &&
    lists.products.length >= 2
  ) {
    return withOptionsLine(text, lists.products);
  }
  return text;
}
