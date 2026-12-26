import { describe, expect, it } from "vitest";

import {
  createSkillChatIndex,
  forgetUnownedSkillChatRuns,
  skillChatMemoryKey,
  skillChatRunsFromHistory,
  type SkillChatIndex,
} from "@/features/agents/runs/skill-chats";

describe("skill chat memory keys", () => {
  it("scopes brand chat and VIP skills separately", () => {
    expect(
      skillChatMemoryKey({ brandChat: true, agentKey: "SECURE_CHAT" }),
    ).toBe("BRAND_CHAT");
    expect(
      skillChatMemoryKey({
        vipSkillKey: "kondor_social",
        agentKey: "SECURE_CHAT",
      }),
    ).toBe("kondor_social");
    expect(skillChatMemoryKey({ agentKey: "VIDEO_GENERATOR" })).toBe(
      "VIDEO_GENERATOR",
    );
  });

  it("builds chat runs from history timestamps", () => {
    const runs = skillChatRunsFromHistory([
      {
        id: "a",
        createdAt: "2026-12-09T10:00:00.000Z",
        startedAt: "2026-12-09T09:59:00.000Z",
        promptExcerpt: "hello",
      },
    ]);
    expect(runs[0]?.createdAt).toBe("2026-12-09T09:59:00.000Z");
    const index = createSkillChatIndex(runs);
    expect(index.chats.length).toBeGreaterThan(0);
    expect(index.activeId).toBeTruthy();
  });

  it("drops chat sheets that belong to another person on the same brand", () => {
    const index: SkillChatIndex = {
      activeId: "mine",
      resumedAt: "2026-12-14T10:00:00.000Z",
      deletedRunIds: ["other-run", "my-deleted"],
      chats: [
        {
          id: "other",
          title: "Their poster",
          since: "2026-12-14T08:00:00.000Z",
          until: "2026-12-14T09:00:00.000Z",
          pinned: false,
          runIds: ["other-run"],
          updatedAt: "2026-12-14T09:00:00.000Z",
        },
        {
          id: "mine",
          title: "Their poster",
          since: "2026-12-14T09:00:00.000Z",
          until: null,
          pinned: false,
          runIds: ["my-run", "other-run"],
          updatedAt: "2026-12-14T10:00:00.000Z",
        },
      ],
    };
    const scoped = forgetUnownedSkillChatRuns(
      index,
      new Set(["my-run", "my-deleted"]),
      [
        {
          id: "my-run",
          createdAt: "2026-12-14T09:30:00.000Z",
          promptExcerpt: "My poster",
        },
      ],
    );
    expect(scoped.chats.map((chat) => chat.id)).toEqual(["mine"]);
    expect(scoped.chats[0]?.runIds).toEqual(["my-run"]);
    expect(scoped.chats[0]?.title).toBe("My poster");
    expect(scoped.deletedRunIds).toEqual(["my-deleted"]);
  });
});
