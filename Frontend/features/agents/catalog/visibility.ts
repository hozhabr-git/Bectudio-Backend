/** Visibility is configured per brand by the platform admin, not by a name blacklist. */
export function isCustomerAgentVisible(...identifiers: Array<string | null | undefined>) {
  return identifiers.some(identifier => Boolean(identifier?.trim()));
}
