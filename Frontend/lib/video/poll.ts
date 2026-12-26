import "server-only";

export const VIDEO_POLL_INTERVAL_MS = 2_000;
export const VIDEO_POLL_MAX_INTERVAL_MS = 10_000;
export const VIDEO_POLL_TIMEOUT_MS = 270_000;
export const HIGGSFIELD_POLL_TIMEOUT_MS = 720_000;

export function sleep(ms: number) {
  if (ms <= 0) return Promise.resolve();
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function nextPollDelay(currentMs: number, maxMs = VIDEO_POLL_MAX_INTERVAL_MS) {
  if (currentMs <= 0) return 0;
  return Math.min(Math.max(currentMs, 1) * 1.5, maxMs);
}
