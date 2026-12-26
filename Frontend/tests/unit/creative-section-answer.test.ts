import { describe, expect, it } from "vitest";

import { creativeSectionAnswer } from "@/features/campaign-studio/creative-ideation/section-response-policy";

describe("creativeSectionAnswer", () => {
  it("removes Persian meta instructions and keeps only the section artifact", () => {
    expect(
      creativeSectionAnswer(
        "پیام اصلی کمپین را ساده و یک‌خطی نگه دارید: هر انتخاب کوچک، شروعی برای حال بهتر است.",
      ),
    ).toBe("هر انتخاب کوچک، شروعی برای حال بهتر است.");
  });

  it("does not rewrite valid campaign content containing a colon", () => {
    const answer = "روایت برند: از انتخاب‌های کوچک تا اعتمادبه‌نفس روزمره.";
    expect(creativeSectionAnswer(answer)).toBe(answer);
  });
});
