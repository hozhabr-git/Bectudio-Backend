export function chatItemSuggestionsEnabled() {
  const raw = (
    process.env.NEXT_PUBLIC_CHAT_ITEM_SUGGESTIONS ??
    process.env.CHAT_ITEM_SUGGESTIONS ??
    "false"
  )
    .trim()
    .toLowerCase();
  if (raw === "0" || raw === "false" || raw === "no" || raw === "off") {
    return false;
  }
  return raw === "1" || raw === "true" || raw === "yes" || raw === "on" || raw === "";
}
