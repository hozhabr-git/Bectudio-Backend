const HIDDEN_CUSTOMER_AGENT_IDENTIFIERS = new Set([
  "BRAND_DIGITAL_ACTIVATION",
  "BRAND_DIGITAL_TWIN",
  "دوقلوی دیجیتال برند",
  "AVATAR",
  "BRAND_PROMOTER",
  "مروج برند",
  "DETAIL_DESIGN",
  "طراحی جزییات",
  "SECURE_CHAT",
  "گفتگوی امن",
  "BEXLOGIX",
  "BEX_LOGIX",
  "بکس لاجیکس",
  "STORY_TELLER",
  "قصه گو",
  "قصه‌گو",
].map(normalizeCustomerAgentIdentifier));

function normalizeCustomerAgentIdentifier(identifier: string) {
  return identifier.trim().toUpperCase().replace(/[\s-]+/g, "_");
}

export function isCustomerAgentVisible(
  ...identifiers: Array<string | null | undefined>
) {
  return !identifiers.some(
    (identifier) =>
      identifier &&
      HIDDEN_CUSTOMER_AGENT_IDENTIFIERS.has(
        normalizeCustomerAgentIdentifier(identifier),
      ),
  );
}
