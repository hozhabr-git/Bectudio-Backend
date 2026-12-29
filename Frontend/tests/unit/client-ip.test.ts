import { describe, expect, it } from "vitest";
import { forwardClientIp } from "@/lib/backend/client-ip";

describe("backend client identity", () => {
  it("uses the edge's single client IP and discards a supplied forwarding chain", () => {
    const target = new Headers({ "X-Forwarded-For": "198.51.100.77" });
    forwardClientIp(target, new Headers({
      "x-real-ip": "203.0.113.9",
      "x-forwarded-for": "198.51.100.99, 10.0.0.1",
    }));
    expect(target.get("X-Forwarded-For")).toBe("203.0.113.9");
  });

  it.each([undefined, "not-an-ip", "203.0.113.9, 198.51.100.1"])(
    "does not forward missing or invalid client IP %s", (ip) => {
      const target = new Headers({ "X-Forwarded-For": "198.51.100.77" });
      forwardClientIp(target, new Headers(ip ? { "x-real-ip": ip } : {}));
      expect(target.has("X-Forwarded-For")).toBe(false);
    },
  );

  it("accepts a single IPv6 address", () => {
    const target = new Headers();
    forwardClientIp(target, new Headers({ "x-real-ip": "2001:db8::1" }));
    expect(target.get("X-Forwarded-For")).toBe("2001:db8::1");
  });
});
