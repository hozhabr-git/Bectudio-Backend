const CHARACTER_ALIASES: Record<string, readonly string[]> = {
  dr: ["doctor", "خانم دکتر", "خانم دکت", "دکتر"],
};

export function characterAliases(name: string) {
  return CHARACTER_ALIASES[name.trim().toLowerCase()] ?? [];
}

export function textMentionsName(text: string, name: string) {
  if (mentionsBoundedName(text, name)) return true;
  return characterAliases(name).some((alias) => mentionsBoundedName(text, alias));
}

function mentionsBoundedName(text: string, name: string) {
  const term = name.trim();
  if (term.length < 2) return false;
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const fence = /[\u0600-\u06FF]/.test(term)
    ? "A-Za-z0-9_\\u0621-\\u064A\\u067E\\u0686\\u0698\\u06A9\\u06AF\\u06CC\\u06F0-\\u06F9"
    : "A-Za-z0-9_";
  return new RegExp(`(^|[^${fence}])@?${escaped}(?=$|[^${fence}])`, "iu").test(text);
}
