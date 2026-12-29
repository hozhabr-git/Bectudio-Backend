import { isIP } from "node:net";

/** Nginx overwrites X-Real-IP at the public edge; never relay an incoming chain. */
export function forwardClientIp(target: Headers, source: Headers) {
  target.delete("X-Forwarded-For");
  const ip = source.get("x-real-ip")?.trim();
  if (ip && isIP(ip)) target.set("X-Forwarded-For", ip);
}
