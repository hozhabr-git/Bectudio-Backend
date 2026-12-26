import { describe, expect, it } from "vitest";

import { emptyChatWelcome } from "@/features/agents/runs/empty-chat-welcome";

describe("empty chat welcome", () => {
  it("introduces a skill in one Persian sentence", () => {
    const welcome = emptyChatWelcome({
      agentName: "Kondor Copywriter",
      agentKey: "SECURE_CHAT",
      brandName: "Kondor",
      vipSkillKey: "SKILLS_KONDOR_COPYWRITER",
    });
    expect(welcome.title).toBe("خوش آمدید! 👋");
    expect(welcome.intro).toBe(
      "من کپی‌رایتر Kondor هستم و مسئول نوشتن متن تایید‌شده برای Kondor با استفاده از دانش و قوانین واقعی برند هستم.",
    );
    expect(welcome).not.toHaveProperty("duties");
    expect(welcome).not.toHaveProperty("note");
  });

  it("welcomes the image skill with the short Persian intro", () => {
    const welcome = emptyChatWelcome({
      agentName: "Graphic Designer",
      agentKey: "IMAGE_GENERATOR",
      brandName: "Kondor",
    });
    expect(welcome.title).toBe("خوش آمدید! 👋");
    expect(welcome.intro).toBe(
      "من تولیدکننده تصویر Kondor هستم و مسئول اجرای تصاویر تایید‌شده برای Kondor با استفاده از دانش و ابزارهای واقعی برند هستم.",
    );
    expect(welcome.detail).toContain("پوستر");
    expect(welcome.detail).toContain("بروشور");
    expect(welcome.detail).toContain("کاتالوگ");
  });

  it("welcomes a brand chat without pretending to be one skill", () => {
    const welcome = emptyChatWelcome({
      agentName: "Kondor",
      agentKey: "SECURE_CHAT",
      brandName: "Kondor",
      brandChat: true,
    });
    expect(welcome.title).toBe("خوش آمدید! 👋");
    expect(welcome.intro).toContain("گفتگوی Kondor");
    expect(welcome.intro).not.toContain("مسئولیت من");
  });
});
