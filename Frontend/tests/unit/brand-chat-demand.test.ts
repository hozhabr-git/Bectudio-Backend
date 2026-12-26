import { describe, expect, it } from "vitest";

import {
  agentKeyForBrandDemand,
  brandPluginCatalog,
  inferBrandDemand,
  parseBrandRouteText,
  brandChatRoute,
  pickSkillForDemand,
  resolveBrandPluginSkill,
} from "@/features/agents/brand-chat/demand";

const skills = [
  {
    key: "KONDOR_POSTER",
    name: "Kondor Poster",
    service: "kondor-poster",
    runtimeAgentKey: "PLUGIN",
    pluginKey: "kondor",
  },
  {
    key: "KONDOR_COPY",
    name: "Kondor Copywriter",
    service: "kondor-copy",
    runtimeAgentKey: "PLUGIN",
    pluginKey: "kondor",
  },
  {
    key: "DIRECTOR_CUT",
    name: "Director Cut",
    service: "director-cut",
    runtimeAgentKey: "VIDEO_GENERATOR",
    pluginKey: "kondor",
  },
  {
    key: "KONDOR_CAMPAIGN",
    name: "Kondor Campaign",
    service: "kondor-campaign",
    runtimeAgentKey: "CAMPAIGN_MAKER",
    pluginKey: "kondor",
  },
];

describe("brand chat demand", () => {
  it("groups a plugin's skills and resolves a skill by name", () => {
    const catalog = brandPluginCatalog(skills);
    expect(catalog).toContain("Plugin kondor");
    expect(catalog).toContain("KONDOR_POSTER");
    expect(catalog).toContain("DIRECTOR_CUT");
    expect(resolveBrandPluginSkill("KONDOR_COPY", skills)?.key).toBe(
      "KONDOR_COPY",
    );
    expect(resolveBrandPluginSkill("copywriter", skills)?.key).toBe(
      "KONDOR_COPY",
    );
  });

  it("keeps a generator skill on its runtime and routes plugin skills by demand", () => {
    expect(agentKeyForBrandDemand("VIDEO_GENERATOR", "chat")).toBe(
      "VIDEO_GENERATOR",
    );
    expect(agentKeyForBrandDemand("PLUGIN", "image")).toBe("IMAGE_GENERATOR");
    expect(agentKeyForBrandDemand("PLUGIN", "visual")).toBe("IMAGE_GENERATOR");
    expect(agentKeyForBrandDemand("PLUGIN", "video")).toBe("VIDEO_GENERATOR");
    expect(agentKeyForBrandDemand("PLUGIN", "campaign")).toBe("CAMPAIGN_MAKER");
    expect(agentKeyForBrandDemand("PLUGIN", "chat")).toBe("SECURE_CHAT");
  });

  it("reads a poster request without a forced tool call", () => {
    expect(inferBrandDemand("یه پوستر بده")).toBe("image");
    expect(
      parseBrandRouteText(
        'Here you go {"skill_key":"KONDOR_POSTER","demand":"image"}',
      ),
    ).toEqual({ skillKey: "KONDOR_POSTER", demand: "image" });
    expect(pickSkillForDemand(skills, "image")?.key).toBe("KONDOR_POSTER");
  });

  it("stays on the active skill while answering and switches when another skill is named", () => {
    expect(
      brandChatRoute({
        prompt: "افراد سلامت‌محور و علاقه‌مند به تندرستی",
        skills,
        activeSkillKey: "KONDOR_COPY",
      })?.skill.key,
    ).toBe("KONDOR_COPY");
    expect(
      brandChatRoute({
        prompt: "ادامه بده",
        skills,
        activeSkillKey: "KONDOR_CAMPAIGN",
      })?.demand,
    ).toBe("campaign");
    expect(
      brandChatRoute({
        prompt: "برو روی Kondor Copywriter",
        skills,
        activeSkillKey: "KONDOR_POSTER",
      })?.skill.key,
    ).toBe("KONDOR_COPY");
    expect(
      brandChatRoute({
        prompt: "یک کمپین بساز",
        skills,
        activeSkillKey: "KONDOR_POSTER",
        requestedSkillKey: "DIRECTOR_CUT",
        requestedDemand: "campaign",
      })?.skill.key,
    ).toBe("KONDOR_CAMPAIGN");
    expect(
      brandChatRoute({
        prompt: "switch to Kondor Copywriter",
        skills,
        activeSkillKey: "KONDOR_CAMPAIGN",
        requestedSkillKey: "KONDOR_CAMPAIGN",
        requestedDemand: "campaign",
      })?.skill.key,
    ).toBe("KONDOR_COPY");
  });
});
