import { describe, expect, it } from "vitest";

import { orderRunsByClicks } from "@/features/agents/runs/skill-chats";

describe("orderRunsByClicks", () => {
  it("puts a slow social question back where it was sent", () => {
    const sales = {
      promptExcerpt: "افزایش فروش",
      started: 3,
      saved: 4,
    };
    const calendar = {
      promptExcerpt: "یه تقویم محتوایی بهم بده",
      started: 20,
      saved: 20,
    };
    const ordered = orderRunsByClicks(
      [sales, calendar],
      [
        { prompt: "یه تقویم محتوایی بهم بده", sentAt: "2026-05-18T10:00:00.000Z" },
        { prompt: "افزایش فروش", sentAt: "2026-05-18T10:00:05.000Z" },
      ],
      (run) => run.started,
      (run) => run.saved,
    );

    expect(ordered.map((item) => item.run.promptExcerpt)).toEqual([
      "یه تقویم محتوایی بهم بده",
      "افزایش فروش",
    ]);
  });
});
