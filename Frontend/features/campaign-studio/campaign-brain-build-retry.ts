export const MAX_CAMPAIGN_BRAIN_BUILD_ATTEMPTS = 3;

const RETRY_DELAYS_MS = [60_000, 5 * 60_000] as const;

export function nextCampaignBrainBuildRetry(attemptCount: number, now = new Date()) {
  if (attemptCount >= MAX_CAMPAIGN_BRAIN_BUILD_ATTEMPTS) return null;

  const delay = RETRY_DELAYS_MS[Math.max(0, attemptCount - 1)] ?? RETRY_DELAYS_MS.at(-1)!;
  return new Date(now.getTime() + delay).toISOString();
}

export function isNonRetryableCampaignBrainBuildError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return [
    "does not have five source documents",
    "source file could not be found",
    "source documents do not belong to this Campaign",
  ].some((fragment) => message.includes(fragment));
}
