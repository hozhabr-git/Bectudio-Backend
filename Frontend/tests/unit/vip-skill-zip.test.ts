import JSZip from "jszip";
import { describe, expect, it } from "vitest";

import {
  brandAssignChoices,
  generalColumnSkills,
  groupPluginSkills,
  inferZipGroup,
  isBrandStudioZip,
  zipMarksStudio,
  namedPluginSkills,
  matchStoredPluginSkill,
  pluginFromZips,
  pluginSharedFiles,
  pluginSkillName,
  skillDisplayName,
  skillsFromZip,
  skillsPrefixedName,
} from "@/features/admin/skill-lines/zip-skills";
import {
  applyDesignMockup,
  applyPresentationChanges,
  blurPresentationLine,
  designMockupLine,
} from "@/features/agents/runs/design-mockup";
import { getAgentSystemPrompt } from "@/features/agents/runs/prompts";
import { skillProductionContract } from "@/features/agents/runs/skill-production-contract";
import {
  alignPromptToChosenProducts,
  limitAnswerToRequestedProducts,
  requestedProductInstruction,
  assembleGenerationPrompt,
  chooseVipSkillStills,
  chosenGenerationLock,
  composeVipSkillPrompt,
  kondorCharacterPrompt,
  ensureStyleReferences,
  generationFontLine,
  keepRequestedProductStills,
  orderVideoReferenceStills,
  isKnowledgeProductAsset,
  listVipSkillImageAssets,
  orderGenerationReferences,
  productAssetsForGeneration,
  productFidelityLock,
  productPhotoLock,
  productSizeSampleId,
  textPanelFidelityLock,
  vipAssetDescriptor,
  vipSkillPackageFeed,
} from "@/features/agents/skills/vip-files";
import type { SkillProjectAsset } from "@/features/agents/skills/project-assets";
import {
  coreStudioAssignDefault,
  resolveTypedAgentType,
} from "@/features/admin/skill-lines/types";

describe("plugin skill names", () => {
  it("defaults an assign role from the skill name", () => {
    expect(coreStudioAssignDefault("skills Kondor Copywriter")).toBe("Copywriter");
    expect(coreStudioAssignDefault("Kondor Visual Brief Director")).toBe(
      "Visual Brief Director",
    );
    expect(coreStudioAssignDefault("Kondor Video Director")).toBe("Video Director");
    expect(coreStudioAssignDefault("Scientific Clarity Writer")).toBe(
      "Scientific Clarity Writer",
    );
    expect(coreStudioAssignDefault("Kondor Image Generator")).toBe("Image Generator");
    expect(resolveTypedAgentType("Campaign")).toBe("CAMPAIGN_MAKER");
    expect(resolveTypedAgentType("Copywriter")).toBe("COPY_WRITER");
    expect(resolveTypedAgentType("Image Generator")).toBe("IMAGE_GENERATOR");
    expect(resolveTypedAgentType("Video Generator")).toBe("VIDEO_GENERATOR");
  });

  it("shows each skill by its name without dashes", () => {
    const skills = namedPluginSkills([
      {
        path: "graphic-designer/skill.md",
        bytes: new TextEncoder().encode("# Graphic Designer\n\nDraw the pack."),
      },
      {
        path: "graphic-designer/characters/Leo.png",
        bytes: new Uint8Array([1]),
      },
      {
        path: "story-teller/skill.md",
        bytes: new TextEncoder().encode("Tell the story."),
      },
    ]);

    expect(skills.map((skill) => skill.name)).toEqual([
      "Graphic Designer",
      "Story Teller",
    ]);
    expect(skills[0]?.files.map((file) => file.path)).toEqual([
      "characters/Leo.png",
    ]);
    expect(skills[1]?.files.map((file) => file.path)).toEqual([]);
    const updated = namedPluginSkills([
      {
        path: "writer/skill.md",
        bytes: new TextEncoder().encode("# Writer"),
      },
      {
        path: "designer/skill.md",
        bytes: new TextEncoder().encode("# Designer"),
      },
      {
        path: "designer/assets/products/renamed-pack.png",
        bytes: new Uint8Array([9]),
      },
    ]);
    expect(updated.map((skill) => skill.name)).toEqual(["Writer", "Designer"]);
    expect(updated[0]?.files.map((file) => file.path)).toEqual([]);
    expect(updated[1]?.files.map((file) => file.path)).toEqual([
      "assets/products/renamed-pack.png",
    ]);
    expect(
      pluginSharedFiles([
        { path: "writer/skill.md", bytes: new Uint8Array() },
        { path: "designer/skill.md", bytes: new Uint8Array() },
        { path: "assets/logos/mark.png", bytes: new Uint8Array([2]) },
      ]).map((file) => file.path),
    ).toEqual(["assets/logos/mark.png"]);
    expect(skillDisplayName("vantori-visual-system")).toBe("Vantori Visual System");
    expect(skillsPrefixedName("Kondor")).toBe("skills Kondor");
    expect(skillsPrefixedName("skills Kondor")).toBe("skills Kondor");
    expect(pluginSkillName("Kondor", "Copywriter", 2)).toBe("skills Kondor Copywriter");
    expect(pluginSkillName("Kondor", "Kondor Copywriter", 2)).toBe(
      "skills Kondor Copywriter",
    );
    expect(pluginSkillName("Launch film", "Graphic Designer", 1)).toBe(
      "skills Launch Film",
    );
    expect(pluginSkillName("skills Brand", "Copywriter", 2)).toBe("skills Brand Copywriter");
    expect(zipMarksStudio("campaign-studio(1)", "Orchestrator")).toBe(false);
    expect(zipMarksStudio("kondor-studio", "Kondor")).toBe(true);
    expect(zipMarksStudio("kondor-campaign", "Campaign")).toBe(false);
    const studioZips = [
      "campaign-studio(1)",
      "core-studio",
      "generative-media-core(1)",
      "identity-studio(1)",
      "publication-studio(1)",
      "social-studio(1)",
    ];
    expect(inferZipGroup("kondor-copywriter", studioZips)).toBe("core-studio");
    expect(inferZipGroup("kondor-campaign", studioZips)).toBe("core-studio");
    expect(inferZipGroup("scientific-clarity-writer", studioZips)).toBe("core-studio");
    expect(inferZipGroup("campaign-copywriter", studioZips)).toBe("campaign-studio(1)");
    expect(
      inferZipGroup("media-model-adapters", studioZips, {
        "media-model-adapters": "generative-media-core(1)",
      }),
    ).toBe("generative-media-core(1)");
    expect(inferZipGroup("core-studio", studioZips)).toBe("core-studio");
    expect(
      brandAssignChoices([
        {
          key: "COPY",
          name: "Kondor Copywriter",
          assigned: false,
          studio: false,
          pluginKey: "SKILLS_KONDOR",
          zipGroup: "core-studio",
        },
        {
          key: "KNOW",
          name: "Kondor Knowledge",
          assigned: false,
          studio: false,
          pluginKey: "SKILLS_KONDOR",
          zipGroup: "core-studio",
        },
        {
          key: "CAMP",
          name: "Campaign Copywriter",
          assigned: false,
          studio: false,
          pluginKey: "SKILLS_KONDOR",
          zipGroup: "campaign-studio(1)",
        },
      ]).map((choice) => ({ name: choice.name, skillKeys: choice.skillKeys })),
    ).toEqual([
      { name: "campaign-studio(1)", skillKeys: ["CAMP"] },
      { name: "core-studio", skillKeys: ["COPY", "KNOW"] },
    ]);
    expect(
      generalColumnSkills(
        brandAssignChoices([
          {
            key: "COPY",
            name: "Kondor Copywriter",
            assigned: false,
            studio: false,
            pluginKey: "SKILLS_KONDOR",
            zipGroup: "core-studio",
          },
          {
            key: "KNOW",
            name: "Kondor Knowledge",
            assigned: false,
            studio: false,
            pluginKey: "SKILLS_KONDOR",
            zipGroup: "core-studio",
          },
          {
            key: "CAMP",
            name: "Campaign Copywriter",
            assigned: false,
            studio: false,
            pluginKey: "SKILLS_KONDOR",
            zipGroup: "campaign-studio(1)",
          },
        ]),
      ),
    ).toEqual({
      skillKeys: ["COPY", "KNOW"],
      rest: [],
    });
    expect(
      generalColumnSkills(
        brandAssignChoices([
          {
            key: "COPY",
            name: "skills Rahmani Copywriter",
            assigned: false,
            studio: false,
            pluginKey: "SKILLS_RAHMANI",
            zipGroup: "Rahmani",
          },
          {
            key: "KNOW",
            name: "skills Rahmani Knowledge",
            assigned: false,
            studio: false,
            pluginKey: "SKILLS_RAHMANI",
            zipGroup: "Rahmani",
          },
          {
            key: "CAMP",
            name: "skills Rahmani Campaign Copywriter",
            assigned: false,
            studio: false,
            pluginKey: "SKILLS_RAHMANI",
            zipGroup: "campaign-studio-0.16.8",
          },
          {
            key: "IDENT",
            name: "skills Rahmani Identity Strategist",
            assigned: false,
            studio: false,
            pluginKey: "SKILLS_RAHMANI",
            zipGroup: "identity-studio-0.15.15",
          },
        ]),
      ),
    ).toEqual({
      skillKeys: ["COPY", "KNOW"],
      rest: [],
    });
    expect(isBrandStudioZip("kondor-studio", "Kondor")).toBe(true);
    expect(isBrandStudioZip("campaign-studio(1)", "Kondor")).toBe(false);
    expect(
      brandAssignChoices(
        [
          {
            key: "C",
            name: "Campaign",
            assigned: false,
            studio: false,
            pluginKey: "PLUGIN",
            zipGroup: "campaign-studio(1)",
          },
          {
            key: "K",
            name: "Kondor",
            assigned: false,
            studio: false,
            pluginKey: "PLUGIN",
            zipGroup: "kondor-studio",
          },
        ],
        "Kondor",
      ).map((choice) => ({ name: choice.name, brandStudio: choice.brandStudio })),
    ).toEqual([
      { name: "kondor-studio", brandStudio: true },
      { name: "campaign-studio(1)", brandStudio: false },
    ]);
    expect(
      brandAssignChoices([
        {
          key: "C1",
          name: "Inner campaign",
          assigned: false,
          studio: false,
          pluginKey: "PLUGIN",
          zipGroup: "campaign-studio(1)",
        },
        {
          key: "C2",
          name: "Other campaign",
          assigned: false,
          studio: false,
          pluginKey: "PLUGIN",
          zipGroup: "campaign-studio(1)",
        },
        {
          key: "G",
          name: "Core",
          assigned: false,
          studio: false,
          pluginKey: "PLUGIN",
          zipGroup: "generative-media-core(1)",
        },
        {
          key: "I",
          name: "Identity",
          assigned: false,
          studio: false,
          pluginKey: "PLUGIN",
          zipGroup: "identity-studio(1)",
        },
        {
          key: "K",
          name: "Kondor",
          assigned: false,
          studio: true,
          pluginKey: "PLUGIN",
          zipGroup: "kondor-studio",
        },
        {
          key: "P",
          name: "Publication",
          assigned: false,
          studio: false,
          pluginKey: "PLUGIN",
          zipGroup: "publication-studio(1)",
        },
        {
          key: "S",
          name: "Social",
          assigned: false,
          studio: false,
          pluginKey: "PLUGIN",
          zipGroup: "social-studio(1)",
        },
      ]).map((choice) => ({
        name: choice.name,
        grouped: choice.grouped,
        skillKeys: choice.skillKeys,
      })),
    ).toEqual([
      {
        name: "campaign-studio(1)",
        grouped: true,
        skillKeys: ["C1", "C2"],
      },
      {
        name: "generative-media-core(1)",
        grouped: true,
        skillKeys: ["G"],
      },
      {
        name: "identity-studio(1)",
        grouped: true,
        skillKeys: ["I"],
      },
      {
        name: "kondor-studio",
        grouped: true,
        skillKeys: ["K"],
      },
      {
        name: "publication-studio(1)",
        grouped: true,
        skillKeys: ["P"],
      },
      {
        name: "social-studio(1)",
        grouped: true,
        skillKeys: ["S"],
      },
    ]);
    expect(
      matchStoredPluginSkill(
        [
          {
            agent_key: "SKILLS_KONDOR_NEW2_KONDOR_CAMPAIGN",
            name: "skills Kondor New2 Kondor Campaign",
            service: "skills-kondor-new2-kondor-campaign",
          },
        ],
        "skills Kondor Campaign",
        "kondor-campaign",
      )?.agent_key,
    ).toBe("SKILLS_KONDOR_NEW2_KONDOR_CAMPAIGN");
    expect(
      groupPluginSkills([
        {
          key: "SKILLS_BRAND_COPYWRITER",
          name: "skills Brand Copywriter",
          pluginKey: "SKILLS_BRAND",
          pluginName: "skills Brand",
          runtimeAgentKey: "PLUGIN",
        },
        {
          key: "SKILLS_BRAND_DIRECTOR",
          name: "skills Brand Director",
          pluginKey: "SKILLS_BRAND",
          pluginName: "skills Brand",
          runtimeAgentKey: "PLUGIN",
        },
        {
          key: "LAUNCH",
          name: "Launch",
          pluginKey: null,
          pluginName: null,
          runtimeAgentKey: "IMAGE_GENERATOR",
        },
      ]).map((plugin) => ({
        key: plugin.key,
        name: plugin.name,
        skills: plugin.skills.map((skill) => skill.key),
      })),
    ).toEqual([
      {
        key: "SKILLS_BRAND",
        name: "skills Brand",
        skills: ["SKILLS_BRAND_COPYWRITER", "SKILLS_BRAND_DIRECTOR"],
      },
    ]);
  });
});

describe("skills from a zip", () => {
  it("imports one directory as one skill and keeps its assets inside", async () => {
    const zip = new JSZip();
    zip.file("Vantori/index.md", "# Index");
    zip.file("Vantori/visual-graphic-patterns.md", "# Patterns");
    zip.file("Vantori/characters/Mateo.png", "png");
    zip.file("Vantori/patterns/Tile.webp", "webp");
    zip.file("Vantori/logo/mark.png", "png");
    zip.file("__MACOSX/Vantori/index.md", "skip");

    const skills = await skillsFromZip(await zip.generateAsync({ type: "uint8array" }));

    expect(skills).toHaveLength(1);
    expect(skills[0]?.name).toBe("");
    expect(skills[0]?.files.map((file) => file.path).sort()).toEqual([
      "characters/Mateo.png",
      "index.md",
      "logo/mark.png",
      "patterns/Tile.webp",
      "visual-graphic-patterns.md",
    ]);
  });

  it("does not turn asset folders at the zip root into skills", async () => {
    const zip = new JSZip();
    zip.file("characters/Mateo.png", "png");
    zip.file("patterns/Tile.webp", "webp");
    zip.file("logo.png", "png");

    const skills = await skillsFromZip(await zip.generateAsync({ type: "uint8array" }));

    expect(skills).toHaveLength(1);
    expect(skills[0]?.name).toBe("");
    expect(skills[0]?.files.map((file) => file.path).sort()).toEqual([
      "characters/Mateo.png",
      "logo.png",
      "patterns/Tile.webp",
    ]);
  });

  it("merges several zip files into one plugin", async () => {
    const characters = new JSZip();
    characters.file("characters/Leo.png", "leo");
    characters.file("characters/Sophia.png", "sophia");
    const patterns = new JSZip();
    patterns.file("Plugin/patterns/Tile.webp", "tile");
    patterns.file("Plugin/skill.md", "# Launch film");
    const logos = new JSZip();
    logos.file("logos/mark.png", "mark");
    logos.file("characters/Leo.png", "leo-replaced");

    const plugin = await pluginFromZips([
      await characters.generateAsync({ type: "uint8array" }),
      await patterns.generateAsync({ type: "uint8array" }),
      await logos.generateAsync({ type: "uint8array" }),
    ]);

    expect(plugin.body).toContain("Launch film");
    expect(plugin.files.map((file) => file.path).sort()).toEqual([
      "characters/Leo.png",
      "characters/Sophia.png",
      "logos/mark.png",
      "patterns/Tile.webp",
    ]);
    const leo = plugin.files.find((file) => file.path === "characters/Leo.png");
    expect(new TextDecoder().decode(leo?.bytes)).toBe("leo-replaced");
  });

  it("opens related skill zips packaged inside one zip", async () => {
    const campaign = new JSZip();
    campaign.file("skill.md", "# Campaign\n\nRoute the work.");
    campaign.file("references/plan.md", "# Plan");
    const knowledge = new JSZip();
    knowledge.file("Knowledge/skill.md", "# Knowledge\n\nShared facts.");
    const outer = new JSZip();
    outer.file(
      "kondor-campaign.zip",
      await campaign.generateAsync({ type: "uint8array" }),
    );
    outer.file(
      "kondor-knowledge.zip",
      await knowledge.generateAsync({ type: "uint8array" }),
    );

    const plugin = await pluginFromZips([
      await outer.generateAsync({ type: "uint8array" }),
    ]);
    const skills = namedPluginSkills(plugin.files);

    expect(skills.map((skill) => skill.folder).sort()).toEqual([
      "kondor-campaign",
      "kondor-knowledge",
    ]);
    expect(skills.find((skill) => skill.folder === "kondor-campaign")?.body).toContain(
      "Route the work.",
    );
    expect(skills.find((skill) => skill.folder === "kondor-knowledge")?.body).toContain(
      "Shared facts.",
    );
    expect(
      skills
        .find((skill) => skill.folder === "kondor-campaign")
        ?.files.map((file) => file.path),
    ).toEqual(["references/plan.md"]);
  });

  it("groups skills from an uploaded zip under that zip file name", async () => {
    const core = new JSZip();
    core.file("kondor-copywriter/skill.md", "# Copy");
    core.file("kondor-knowledge/skill.md", "# Knowledge");
    core.file("core-studio/plugin.json", "{}");
    const campaign = new JSZip();
    campaign.file("campaign-copywriter/skill.md", "# Campaign");
    campaign.file("campaign-strategist/skill.md", "# Strategy");

    const plugin = await pluginFromZips([
      {
        name: "core-studio.zip",
        data: await core.generateAsync({ type: "uint8array" }),
      },
      {
        name: "campaign-studio(1).zip",
        data: await campaign.generateAsync({ type: "uint8array" }),
      },
    ]);
    const skills = namedPluginSkills(plugin.files);

    expect(skills.find((skill) => skill.folder === "kondor-copywriter")?.zipGroup).toBe(
      "core-studio",
    );
    expect(skills.find((skill) => skill.folder === "kondor-knowledge")?.zipGroup).toBe(
      "core-studio",
    );
    expect(skills.find((skill) => skill.folder === "campaign-copywriter")?.zipGroup).toBe(
      "campaign-studio(1)",
    );
    expect(skills.find((skill) => skill.folder === "campaign-strategist")?.zipGroup).toBe(
      "campaign-studio(1)",
    );
  });
});

describe("vip skill assets", () => {
  it("reads characters, logos, products, and patterns from nested asset folders", () => {
    expect(vipAssetDescriptor("characters/Leo.png").label).toBe("Characters");
    expect(vipAssetDescriptor("assets/logo/vantori-logo-blue.png")).toEqual({
      kind: "logo",
      label: "Logo",
    });
    expect(vipAssetDescriptor("assets/pattern/vantori-pattern-2.png").label).toBe(
      "Patterns",
    );
    expect(vipAssetDescriptor("assets/product/vantori-coconut-pure-water.png").label).toBe(
      "Products",
    );
    expect(vipAssetDescriptor("assets/packaging/vantori-Vitamin-C-Ginger-Soft-Pack.png").label).toBe(
      "Packaging",
    );
    expect(vipAssetDescriptor("assets/icon.svg").label).toBe("Logo");
    expect(vipAssetDescriptor("assets/icons/memowell-icon.png")).toEqual({
      kind: "logo",
      label: "Icons",
    });
    expect(vipAssetDescriptor("assets/brand/kondor-logo.png").label).toBe("Brand");
    expect(vipAssetDescriptor("assets/backgrounds/memowell-memory-background.png").label).toBe(
      "Backgrounds",
    );
    expect(vipAssetDescriptor("assets/moods/image-mood-medical.jpg").label).toBe(
      "Moods",
    );
    expect(vipAssetDescriptor("assets/panels/product/memowell-panel.png").label).toBe(
      "Patterns",
    );
    expect(
      vipAssetDescriptor("assets/panels/shape-templates/memowell-panel-shape.svg"),
    ).toEqual({
      kind: "reference",
      label: "Panel curves",
    });
    expect(vipAssetDescriptor("assets/product-size/product-size-1.jpg")).toEqual({
      kind: "reference",
      label: "Product sizes",
    });
    expect(vipAssetDescriptor("products/memowell-front.png").label).toBe("Products");

    const vantori = vipSkillPackageFeed("VANTORII");
    if (vantori) {
      expect(vantori).toContain("Characters:");
      expect(vantori).toContain("@Mateo");
      expect(vantori).toContain("@Leo");
      expect(vantori).toContain("Logo:");
      expect(vantori).toContain("@vantori-logo-blue");
      expect(vantori).toContain("Patterns:");
      expect(vantori).toContain("@vantori-pattern-2");
      expect(vantori).toContain("Products:");
      expect(vantori).toContain("@vantori-coconut-pure-water");
      expect(vantori).toContain("Packaging:");
      expect(vantori).toContain("@vantori-Vitamin-C-Ginger-Soft-Pack");
    }

    const feed = vipSkillPackageFeed("SKILLS_KONDOR_NEW_HOZHI_KONDOR_KNOWLEDGE");
    expect(feed).toContain("Icons:");
    expect(feed).toContain("@memowell-icon");
    expect(feed).toContain("@genuwell-icon");
    expect(feed).toContain("@strowell-icon");
    expect(feed).toContain("Products:");
    expect(feed).toContain("@memowell");
    expect(feed).toContain("Product files:");
    expect(feed).toContain("@memowell-front");
    expect(feed).toContain("Patterns:");
    expect(feed).toContain("@memowell-panel");
    expect(feed).toContain("Product sizes:");
    expect(feed).toContain("@Memowell");
    expect(feed).toContain("@Genuwell (1)");
    expect(feed).toContain("@Strowell (1)");
    expect(feed).toContain("Brand:");
    expect(feed).toContain("@kondor-logo");
    expect(feed).toContain("Characters:");
    expect(feed).toContain("@dr");
    expect(feed).toContain("Fonts:");
    expect(feed).toContain("@prompt");
    expect(feed).toContain("@dubai");

    const imageGenerator = "SKILLS_KONDOR_NEW_HOZHI_KONDOR_IMAGE_GENERATOR";
    const names = listVipSkillImageAssets(imageGenerator).map((asset) => asset.name);
    expect(names).toContain("memowell");
    expect(names).toContain("memowell-icon");
    expect(names).toContain("kondor-logo");
    expect(names).toContain("Memowell");
    expect(names).toContain("memowell-panel-shape");
    expect(names).toContain("Genuwell (1)");
    expect(names).toContain("Strowell (1)");
    expect(names).toContain("dr");
    const library = listVipSkillImageAssets(imageGenerator);
    const memowell = library.find(
      (asset) => asset.kind === "product" && asset.name.toLowerCase() === "memowell",
    );
    const attached = ensureStyleReferences(
      memowell ? [memowell] : [],
      library,
      "Memowell poster",
    ).map((asset) => asset.name);
    expect(attached).toContain("memowell");
    expect(attached).toContain("Memowell");
    expect(attached).toContain("memowell-panel-shape");
    expect(attached).not.toContain("strowell-panel-shape");
    expect(attached).not.toContain("genuwell-panel-shape");
    expect(attached).not.toContain("Genuwell (1)");
    expect(attached).not.toContain("Strowell (1)");
    expect(generationFontLine(imageGenerator)).toContain("@prompt");
    expect(generationFontLine(imageGenerator)).toContain("@dubai");
    expect(generationFontLine(imageGenerator, "en")).toContain("@prompt");
    expect(generationFontLine(imageGenerator, "en")).not.toContain("@dubai");
    expect(generationFontLine(imageGenerator, "en")).toContain("Chat language does not choose");
    expect(generationFontLine(imageGenerator, "fa")).toContain("@dubai");
    expect(generationFontLine(imageGenerator, "fa")).not.toContain("@prompt");
  });

  it("uses the artwork language font, not both chat fonts", () => {
    const imageGenerator = "SKILLS_KONDOR_NEW_HOZHI_KONDOR_IMAGE_GENERATOR";
    const english = generationFontLine(imageGenerator, "en");
    const persian = generationFontLine(imageGenerator, "fa");
    expect(english).toContain("@prompt");
    expect(english).not.toContain("@dubai");
    expect(english).toContain("Chat language does not choose");
    expect(persian).toContain("@dubai");
    expect(persian).not.toContain("@prompt");
    expect(persian).toContain("On-image text is Persian");
  });
});

function skillAsset(
  name: string,
  kind: SkillProjectAsset["kind"],
  filePath = `${kind}/${name}.png`,
): SkillProjectAsset {
  return {
    projectKey: "VANTORII",
    kind,
    name,
    fileName: `${name}.png`,
    filePath,
    mimeType: "image/png",
  };
}

describe("vip character sheets", () => {
  const assets = [
    skillAsset("Leo", "character"),
    skillAsset("Sophia", "character"),
    skillAsset("mark", "logo"),
  ];

  it("sends no character sheet when the prompt names none", () => {
    expect(chooseVipSkillStills(assets, "a street scene").map((asset) => asset.name)).toEqual([]);
  });

  it("does not attach roster characters when the user never chose one", () => {
    const production = "PROMPT: Leo and Sophia stand beside the product.";
    expect(
      chooseVipSkillStills(assets, production, 8, production, "a poster of the bottle").map(
        (asset) => asset.name,
      ),
    ).toEqual([]);
  });

  it("sends the named character sheet and keeps other mentioned files", () => {
    expect(
      chooseVipSkillStills(assets, "@Leo beside the mark logo").map((asset) => asset.name),
    ).toEqual(["Leo", "mark"]);
  });

  it("reads logo, pattern, and product files from assets folders by name", () => {
    const library = [
      skillAsset("Blue", "logo", "assets/logo/Blue.png"),
      skillAsset("Tile", "pattern", "assets/pattern/Tile.png"),
      skillAsset("Soda", "product", "assets/product/Soda.png"),
      skillAsset("Pack", "product", "assets/packaging/Pack.png"),
    ];

    expect(
      chooseVipSkillStills(library, "show the pattern and product").map((asset) => asset.name),
    ).toEqual(["Tile", "Soda"]);
    expect(chooseVipSkillStills(library, "the packaging").map((asset) => asset.name)).toEqual([
      "Pack",
    ]);
    expect(chooseVipSkillStills(library, "@Blue").map((asset) => asset.name)).toEqual(["Blue"]);
  });

  it("sends only the products named in the selection when the menu listed more", () => {
    const products = [
      skillAsset("memowell (1)", "product", "assets/product/memowell (1).jpg"),
      skillAsset("strowell (1)", "product", "assets/product/strowell (1).jpg"),
      skillAsset("genuwell (1)", "product", "assets/product/genuwell (1).jpg"),
      skillAsset("memowell-front", "product", "assets/products/memowell-front.png"),
      skillAsset("strowell-front", "product", "assets/products/strowell-front.png"),
      skillAsset("genuwell-front", "product", "assets/products/genuwell-front.png"),
    ];
    const menu = "1. Memowell — @memowell\n2. Strowell — @strowell\n3. Genuwell — @genuwell";
    const selection = "Strowell — @strowell، Genuwell — @genuwell";
    const generation =
      "Incorporate the Strowell and Genuwell products subtly within the environment.";

    expect(
      chooseVipSkillStills(
        products,
        `${menu}\n${selection}\n${generation}`,
        8,
        `${selection}\n${generation}`,
      ).map((asset) => asset.name),
    ).toEqual([
      "strowell (1)",
      "genuwell (1)",
      "strowell-front",
      "genuwell-front",
    ]);
    expect(
      chooseVipSkillStills(
        products,
        "فرمت خروجی: پست اینستاگرام",
        8,
        "Strowell — @strowell، Genuwell — @genuwell",
      ).map((asset) => asset.name),
    ).toEqual([
      "strowell (1)",
      "genuwell (1)",
      "strowell-front",
      "genuwell-front",
    ]);
  });

  it("sends only the characters the user chose when the menu and scene name everyone", () => {
    const people = [
      skillAsset("parisa", "character"),
      skillAsset("arash", "character"),
      skillAsset("hozhabr", "character"),
      skillAsset("mateo", "character"),
    ];
    const menu = "Which characters?\nOPTIONS: parisa | arash | hozhabr | mateo";
    const selection = "parisa، arash";
    const scene = "parisa, arash, hozhabr, and mateo walk together at night.";

    expect(
      chooseVipSkillStills(
        people,
        `${menu}\n${selection}\n${scene}`,
        8,
        `${selection}\n${scene}`,
        selection,
      ).map((asset) => asset.name),
    ).toEqual(["parisa", "arash"]);
  });

  it("sends every product the scenario names, including ones beyond the first choice", () => {
    const products = [
      skillAsset("memowell (1)", "product", "assets/product/memowell (1).jpg"),
      skillAsset("strowell (1)", "product", "assets/product/strowell (1).jpg"),
      skillAsset("genuwell (1)", "product", "assets/product/genuwell (1).jpg"),
    ];
    const selection = "Strowell";
    const scene = "Place Memowell, Strowell, and Genuwell on the table.";

    expect(
      chooseVipSkillStills(
        products,
        `OPTIONS: memowell | strowell | genuwell\n${selection}\n${scene}`,
        8,
        `${selection}\n${scene}`,
        selection,
      ).map((asset) => asset.name),
    ).toEqual(["memowell (1)", "strowell (1)", "genuwell (1)"]);
  });

  it("prefers product front photos over bare family product files", () => {
    const products = [
      skillAsset("memowell", "product", "assets/products/memowell.png"),
      skillAsset("strowell", "product", "assets/products/strowell.jpg"),
      skillAsset("memowell-front", "product", "assets/products/memowell-front.png"),
      skillAsset("strowell-front", "product", "assets/products/strowell-front.png"),
    ];

    expect(
      chooseVipSkillStills(
        products,
        "Create a poster with memowell and strowell",
        8,
        "memowell and strowell",
        "memowell and strowell",
      ).map((asset) => asset.name),
    ).toEqual(["memowell-front", "strowell-front"]);
  });

  it("uses only knowledge/assets/products when those product photos exist", () => {
    const library = [
      skillAsset(
        "genuwell",
        "product",
        "vip-skills/skills/kondor5/kondor-knowledge/assets/products/genuwell.jpg",
      ),
      skillAsset(
        "strowell-front",
        "product",
        "vip-skills/skills/kondor5/kondor-brand-creative/assets/products/strowell-front.png",
      ),
      skillAsset(
        "memowell-front",
        "product",
        "vip-skills/skills/kondor5/kondor-brand-creative/assets/products/memowell-front.png",
      ),
      skillAsset(
        "strowell-icon",
        "logo",
        "vip-skills/skills/kondor5/kondor-knowledge/assets/icons/strowell-icon.png",
      ),
    ];

    expect(isKnowledgeProductAsset(library[0]!)).toBe(true);
    expect(isKnowledgeProductAsset(library[1]!)).toBe(false);
    expect(productAssetsForGeneration(library).map((asset) => asset.name)).toEqual([
      "genuwell",
    ]);
    expect(
      chooseVipSkillStills(
        library,
        "Create a poster with genuwell and strowell",
        8,
        "genuwell and strowell",
        "genuwell and strowell",
      ).map((asset) => asset.name),
    ).toEqual(["genuwell"]);
  });

  it("keeps the pack back out of a poster unless the user asks for the back", () => {
    const products = [
      skillAsset("memowell-front", "product", "assets/products/memowell-front.png"),
      skillAsset("memowell-back", "product", "assets/products/memowell-back.jpg"),
      skillAsset("strowell-front", "product", "assets/products/strowell-front.png"),
      skillAsset("strowell-back", "product", "assets/products/strowell-back.jpg"),
      skillAsset("genuwell-front", "product", "assets/products/genuwell-front.png"),
      skillAsset("genuwell-back", "product", "assets/products/genuwell-back.jpg"),
    ];
    const question =
      "QUESTION: Which product would you like to feature on the poster? The options are Genuwell, Memowell, or Strowell.";

    expect(chooseVipSkillStills(products, question, 8, "", "").map((asset) => asset.name)).toEqual(
      [],
    );
    expect(
      chooseVipSkillStills(products, "Memowell poster", 8, "Memowell", "Memowell").map(
        (asset) => asset.name,
      ),
    ).toEqual(["memowell-front"]);
    expect(
      chooseVipSkillStills(
        products,
        "show the back of Memowell",
        8,
        "show the back of Memowell",
        "show the back of Memowell",
      ).map((asset) => asset.name),
    ).toEqual(["memowell-front", "memowell-back"]);
  });

  it("keeps every product the scenario names, not only the user's first choice", () => {
    const products = [
      skillAsset("memowell-front", "product", "assets/products/memowell-front.png"),
      skillAsset("strowell-front", "product", "assets/products/strowell-front.png"),
      skillAsset("genuwell-front", "product", "assets/products/genuwell-front.png"),
    ];
    const production =
      'Show exactly two products only: @memowell and @strowell, both at the exact same visual size.';

    expect(
      chooseVipSkillStills(products, production, 8, production, "memowell").map(
        (asset) => asset.name,
      ),
    ).toEqual(["memowell-front", "strowell-front"]);
    const aligned = alignPromptToChosenProducts(production, "memowell", [
      "memowell",
      "strowell",
      "genuwell",
    ]);
    expect(aligned).toMatch(/strowell/i);
    expect(aligned).not.toMatch(/exactly one product/i);
    expect(aligned).not.toMatch(/genuwell/i);
    const copy = [
      "Copy",
      "مشاوره دارویی بهتر، با تفکیک روشنِ نقش هر محصول آغاز می‌شود.",
      "",
      "Memowell در قلمرو healthy cognitive aging و memory support قرار می‌گیرد.",
      "Strowell باید بر اساس authorized route فعلی معرفی شود.",
      "Genuwell حول joint health و mobility تعریف می‌شود.",
    ].join("\n");
    const names = ["Memowell", "Strowell", "Genuwell"];
    const focused = limitAnswerToRequestedProducts(copy, "فقط Memowell", names);
    expect(focused).toContain("Memowell");
    expect(focused).not.toMatch(/Strowell|Genuwell/);
    expect(focused).toContain("نقش هر محصول");
    expect(requestedProductInstruction("فقط Memowell", names)).toContain(
      "only for Memowell",
    );
    expect(requestedProductInstruction("فقط Memowell", names)).toContain(
      "must contain only Memowell",
    );
    expect(
      keepRequestedProductStills(
        [
          { id: "memowell-front", role: "product" },
          { id: "strowell-front", role: "product" },
          { id: "genuwell-front", role: "product" },
          { id: "kondor", role: "logo" },
        ],
        "فقط Memowell",
      ).map((still) => still.id),
    ).toEqual(["memowell-front", "kondor"]);
    expect(
      orderVideoReferenceStills([
        { id: "dr", role: "character" },
        { id: "Memowell-size", role: "reference" },
        { id: "memowell-front", role: "product" },
        { id: "memowell-panel-shape", role: "reference" },
        { id: "kondor-logo", role: "logo" },
      ]).map((still) => still.id),
    ).toEqual(["memowell-front", "dr", "Memowell-size", "kondor-logo"]);
    expect(requestedProductInstruction("همه محصولات", names)).toBe("");
    const viewNames = ["memowell-front", "strowell-front", "genuwell-front"];
    expect(limitAnswerToRequestedProducts(copy, "Memowell", viewNames)).not.toMatch(
      /Strowell|Genuwell/,
    );
  });

  it("locks generation to the chosen characters, products, and time of day", () => {
    const lock = chosenGenerationLock("parisa، arash\nStrowell\nصبح", [
      { id: "parisa", role: "character" },
      { id: "arash", role: "character" },
      { id: "hozhabr", role: "character" },
      { id: "strowell (1)", role: "product" },
      { id: "genuwell (1)", role: "product" },
    ]);

    expect(lock).toContain("Include only these characters: @parisa, @arash.");
    expect(lock).not.toContain("@hozhabr");
    expect(lock).toContain("@strowell (1)");
    expect(lock).not.toContain("@genuwell");
    expect(lock).toContain("Time of day: morning.");
    expect(lock).toContain("exact same visual size");
    expect(lock).toContain("Do not change any product detail");
  });

  it("locks multiple products to one matched visual size", () => {
    const lock = chosenGenerationLock("Memowell and Genuwell", [
      { id: "memowell-front", role: "product" },
      { id: "genuwell-front", role: "product" },
    ]);

    expect(lock).toContain("@memowell-front");
    expect(lock).toContain("@genuwell-front");
    expect(lock).toContain("share one matched scale");
    expect(lock).toContain("exact same visual size");
    expect(lock).toContain("not only one of them");
  });

  it("uses the doctor photo when the user names her and writes makeup into the prompt", () => {
    const people = [
      skillAsset("dr", "character", "assets/characters/dr.png"),
      skillAsset("Leo", "character"),
    ];
    const request = "خانم دکتر با آرایش ملایم و رژ قرمز کنار محصول";

    expect(chooseVipSkillStills(people, request).map((asset) => asset.name)).toEqual(["dr"]);
    expect(chooseVipSkillStills(people, "a street scene").map((asset) => asset.name)).toEqual([]);

    const lock = chosenGenerationLock(
      "The doctor stands beside the pack.",
      [
        { id: "dr", role: "character" },
        { id: "Leo", role: "character" },
      ],
      request,
    );

    expect(lock).toContain("Include only these characters: @dr.");
    expect(lock).toContain("assets/characters/dr.png");
    expect(lock).toContain("آرایش ملایم و رژ قرمز");
    expect(lock).toContain("do not repeat a face");
    expect(lock).not.toContain("@Leo");
  });

  it("does not attach the doctor when the user only approves a scenario", () => {
    const people = [
      skillAsset("dr", "character", "assets/characters/dr.png"),
      skillAsset("Leo", "character"),
    ];
    const scenario = "Dr stands beside the pack.";

    expect(
      chooseVipSkillStills(people, scenario, 8, scenario, "تایید").map((asset) => asset.name),
    ).toEqual([]);
    expect(
      chooseVipSkillStills(people, scenario, 8, scenario, "خانم دکتر کنار محصول\nتایید").map(
        (asset) => asset.name,
      ),
    ).toEqual(["dr"]);
    expect(
      chooseVipSkillStills(people, scenario, 8, scenario, "یک پوستر").map((asset) => asset.name),
    ).toEqual([]);
  });

  it("places a ماک‌آپ on a billboard in the image prompt", () => {
    const prompt = applyDesignMockup(
      'Create a promotional poster and add the slogan "سلامتی از همین الان شروع میشه" in a mockup design.',
      "شعار به صورت ماک‌آپ",
    );

    expect(prompt).toContain(designMockupLine);
    expect(prompt).toContain("billboard");
    const production = skillProductionContract(true);
    expect(production).toContain("billboard");
    expect(production).toContain("shape, texture");
    expect(production).toContain("In every language");
    expect(production).toContain("do not redraw or invent a new icon or logo");
  });

  it("sends the named product photographs instead of only their panels", () => {
    const products = [
      skillAsset("genuwell-front", "product", "assets/products/genuwell-front.png"),
      skillAsset("memowell-front", "product", "assets/products/memowell-front.png"),
      skillAsset("strowell-front", "product", "assets/products/strowell-front.png"),
      skillAsset("genuwell-panel", "pattern", "assets/panels/product/genuwell-panel.png"),
      skillAsset("memowell-panel", "pattern", "assets/panels/product/memowell-panel.png"),
      skillAsset("strowell-panel", "pattern", "assets/panels/product/strowell-panel.png"),
    ];
    const production =
      "A mockup featuring the Genuwell and Strowell products displayed without the doctor.";

    expect(
      chooseVipSkillStills(products, production, 8, production, production).map(
        (asset) => asset.name,
      ),
    ).toEqual(["genuwell-front", "strowell-front"]);
  });

  it("writes a requested blur around the product and keeps the pack unchanged", () => {
    const prompt = applyPresentationChanges(
      "A Memowell poster in the clinic.",
      "پس‌زمینه را بلور کن و کراپ مربع باشد",
    );

    expect(prompt).toContain("پس‌زمینه را بلور کن و کراپ مربع باشد");
    expect(prompt).toContain(blurPresentationLine);
    expect(prompt).toContain("Keep the product itself sharp");
    expect(chosenGenerationLock("Memowell", [{ id: "memowell-front", role: "product" }])).toContain(
      "texture",
    );
    expect(chosenGenerationLock("Memowell", [{ id: "memowell-front", role: "product" }])).toContain(
      "leaves the product image unchanged",
    );
  });

  it("locks icons and brand marks only when the user asks for them", () => {
    const stills = [
      { id: "memowell-front", role: "product" },
      { id: "memowell-icon", role: "logo" },
      { id: "memowell-logo", role: "logo" },
      { id: "kondor-logo", role: "logo" },
    ];
    expect(chosenGenerationLock("Memowell", stills)).not.toContain(
      "Use these exact product icons",
    );
    expect(chosenGenerationLock("Memowell", stills)).toContain(
      "Do not add icons, logos, patterns into the artwork unless the user asked for them",
    );
    expect(chosenGenerationLock("Memowell", stills)).toContain(
      "Show each logo or brand mark at most once",
    );

    const lock = chosenGenerationLock(
      "Memowell with icon and logo",
      stills,
      "add the icon and logo",
    );

    expect(lock).toContain("Use these exact product icons");
    expect(lock).toContain("@memowell-icon");
    expect(lock).toContain("Use these exact brand marks");
    expect(lock).toContain("@memowell-logo");
    expect(lock).toContain("@kondor-logo");
    expect(lock).toContain("at most once");
    expect(lock).toContain("Do not redraw, recolor, restyle");
  });

  it("tells an unnamed scene that people must not repeat", () => {
    const lock = chosenGenerationLock("a woman and a man in the clinic", []);

    expect(lock).toContain("Every person is a different individual");
    expect(lock).toContain("Do not repeat a face");
  });

  it("keeps the current image first and still sends the product and pattern", () => {
    const ordered = orderGenerationReferences({
      brand: [
        { id: "genuwell-front", role: "product" },
        { id: "Tile", role: "pattern" },
        { id: "mark", role: "logo" },
      ],
      edit: { id: "current-image", role: "reference" },
      history: [{ id: "previous-1", role: "reference" }],
      limit: 4,
    });

    expect(ordered.map((item) => item.id)).toEqual([
      "current-image",
      "genuwell-front",
      "mark",
      "Tile",
    ]);
  });

  it("keeps only the product by default and adds extras when asked", () => {
    const product = skillAsset("Soda", "product", "assets/product/Soda.png");
    const pattern = skillAsset("Tile", "pattern", "assets/pattern/Tile.png");
    const logo = skillAsset("Blue", "logo", "assets/logo/Blue.png");

    expect(
      ensureStyleReferences([product], [product, pattern, logo], "Soda").map(
        (asset) => asset.name,
      ),
    ).toEqual(["Soda", "Blue"]);
    expect(
      ensureStyleReferences(
        [product],
        [product, pattern, logo],
        "Soda with the logo and pattern",
      ).map((asset) => asset.name),
    ).toEqual(["Soda", "Blue", "Tile"]);
  });

  it("does not treat no icons/logos/patterns in a production brief as a request", () => {
    const product = skillAsset(
      "memowell-front",
      "product",
      "assets/products/memowell-front.png",
    );
    const library = [
      product,
      skillAsset("memowell-icon", "logo", "assets/icons/memowell-icon.png"),
      skillAsset("memowell-logo", "logo", "assets/brand/memowell-logo.png"),
      skillAsset("genuwell-logo", "logo", "assets/brand/genuwell-logo.png"),
      skillAsset("strowell-logo", "logo", "assets/brand/strowell-logo.png"),
      skillAsset("Tile", "pattern", "assets/pattern/Tile.png"),
      skillAsset(
        "type-and-logo-scale-reference",
        "reference",
        "assets/references/type-and-logo-scale-reference.jpg",
      ),
      skillAsset(
        "canonical-panel-reference-01",
        "pattern",
        "assets/panels/canonical/canonical-panel-reference-01.jpg",
      ),
    ];
    const brief =
      "Memowell poster. No icons, no extra logos, no patterns, no added brand marks unless requested, no additional products.";

    expect(
      ensureStyleReferences([product], library, brief).map((asset) => asset.name),
    ).toEqual([
      "memowell-front",
      "type-and-logo-scale-reference",
      "canonical-panel-reference-01",
    ]);
    expect(
      chosenGenerationLock("Memowell", [
        { id: "memowell-front", role: "product" },
        { id: "memowell-icon", role: "logo" },
        { id: "memowell-logo", role: "logo" },
      ], brief),
    ).not.toContain("Use these exact product icons");
    expect(
      chosenGenerationLock("Memowell", [
        { id: "memowell-front", role: "product" },
        { id: "memowell-icon", role: "logo" },
        { id: "memowell-logo", role: "logo" },
      ], brief),
    ).not.toContain("Use these exact brand marks");
  });

  it("adds icon, panel, brand, product-size, and background only when asked", () => {
    const memowell = skillAsset("memowell-front", "product", "assets/products/memowell-front.png");
    const genuwell = skillAsset("genuwell-front", "product", "assets/products/genuwell-front.png");
    const library = [
      memowell,
      genuwell,
      skillAsset("memowell-icon", "logo", "assets/icons/memowell-icon.png"),
      skillAsset("genuwell-icon", "logo", "assets/icons/genuwell-icon.png"),
      skillAsset("product-size-1", "pattern", "assets/product-size/product-size-1.jpg"),
      skillAsset("product-size", "pattern", "assets/product-size/product-size.jpg"),
      skillAsset("memowell-panel", "pattern", "assets/panels/product/memowell-panel.png"),
      skillAsset("genuwell-panel", "pattern", "assets/panels/product/genuwell-panel.png"),
      skillAsset(
        "canonical-panel-reference-01",
        "pattern",
        "assets/panels/canonical/canonical-panel-reference-01.jpg",
      ),
      skillAsset(
        "type-and-logo-scale-reference",
        "reference",
        "assets/references/type-and-logo-scale-reference.jpg",
      ),
      skillAsset("memowell-logo", "logo", "assets/brand/memowell-logo.png"),
      skillAsset("kondor-logo", "logo", "assets/brand/kondor-logo.png"),
      skillAsset(
        "memowell-memory-background",
        "reference",
        "assets/backgrounds/memowell-memory-background.png",
      ),
    ];

    expect(
      ensureStyleReferences([memowell], library, "Memowell").map((asset) => asset.name),
    ).toEqual([
      "memowell-front",
      "kondor-logo",
      "product-size-1",
      "product-size",
      "type-and-logo-scale-reference",
      "canonical-panel-reference-01",
    ]);
    expect(
      ensureStyleReferences(
        [memowell],
        library,
        "Memowell with icon, logo, panel, product-size, and background",
      ).map((asset) => asset.name),
    ).toEqual([
      "memowell-front",
      "kondor-logo",
      "product-size-1",
      "product-size",
      "memowell-icon",
      "memowell-logo",
      "memowell-panel",
      "memowell-memory-background",
      "type-and-logo-scale-reference",
      "canonical-panel-reference-01",
    ]);
  });

  it("keeps the Kondor logo and canonical panel when size samples fill the list", () => {
    const memowell = skillAsset(
      "memowell-front",
      "product",
      "assets/products/memowell-front.png",
    );
    const strowell = skillAsset(
      "strowell-front",
      "product",
      "assets/products/strowell-front.png",
    );
    const library = [
      memowell,
      strowell,
      skillAsset(
        "memowell-panel-shape",
        "reference",
        "assets/panels/shape-templates/memowell-panel-shape.svg",
      ),
      skillAsset(
        "strowell-panel-shape",
        "reference",
        "assets/panels/shape-templates/strowell-panel-shape.svg",
      ),
      skillAsset("Memowell-size", "reference", "assets/product-size/Memowell-size.jpg"),
      skillAsset("Strowell-size", "reference", "assets/product-size/Strowell-size.jpg"),
      skillAsset("R01-ruler-size", "reference", "assets/product-size/R01-ruler-size.jpg"),
      skillAsset("R02-ruler-size", "reference", "assets/product-size/R02-ruler-size.jpg"),
      skillAsset("Strowell-2-size", "reference", "assets/product-size/Strowell-2-size.jpg"),
      skillAsset("kondor-pharma-logo", "logo", "assets/brand/kondor-pharma-logo.png"),
      skillAsset(
        "canonical-panel-reference-01",
        "reference",
        "assets/panels/canonical/canonical-panel-reference-01.jpg",
      ),
    ];

    const names = ensureStyleReferences(
      [memowell, strowell],
      library,
      "Memowell and Strowell poster",
    ).map((asset) => asset.name);

    expect(names).toContain("kondor-pharma-logo");
    expect(names).toContain("canonical-panel-reference-01");
    expect(names.length).toBeLessThanOrEqual(12);
  });

  it("sends product-size files as scale samples and uses only their size", () => {
    const memowell = skillAsset(
      "memowell-front",
      "product",
      "assets/products/memowell-front.png",
    );
    const size = skillAsset(
      "shelf-scale",
      "reference",
      "assets/product-size/shelf-scale.jpg",
    );
    const lock = chosenGenerationLock("Memowell", [
      { id: "memowell-front", role: "product" },
      { id: "product-size", role: "reference", sample: "product-size" },
      { id: size.name, role: "reference", sample: "product-size" },
    ]);

    expect(
      ensureStyleReferences([memowell], [memowell, size], "Memowell poster").map(
        (asset) => asset.name,
      ),
    ).toEqual(["memowell-front", "shelf-scale"]);
    expect(lock).toContain(
      "Product size samples: @product-size, @shelf-scale.",
    );
    expect(lock).toContain("Observe only the size of the product");
    expect(lock).toContain("The hand is a size guide only.");
    expect(lock).toContain(
      "Do not copy the hand, person, scene, background, or product appearance from a product size sample.",
    );
  });

  it("keeps a product photo when a product-size sample shares its name", () => {
    const product = skillAsset("memowell", "product", "assets/products/memowell.png");
    const size = skillAsset("Memowell", "reference", "assets/product-size/Memowell.jpg");
    const front = skillAsset(
      "memowell-front",
      "product",
      "assets/products/memowell-front.png",
    );

    expect(
      ensureStyleReferences([front], [product, front, size], "Memowell poster").map(
        (asset) => asset.name,
      ),
    ).toEqual(["memowell-front", "Memowell"]);
    expect(productSizeSampleId("Memowell")).toBe("Memowell-size");
    expect(productSizeSampleId("Genuwell (1)")).toBe("Genuwell-1-size");
    expect(productSizeSampleId("product-size-1")).toBe("product-size-1");
  });

  it("sends the product-size sample on an edit when the note does not repeat the product", () => {
    const front = skillAsset(
      "memowell-front",
      "product",
      "assets/products/memowell-front.png",
    );
    const strowell = skillAsset(
      "strowell-front",
      "product",
      "assets/products/strowell-front.png",
    );
    const size = skillAsset(
      "Memowell",
      "reference",
      "assets/product-size/Memowell.jpg",
    );
    const other = skillAsset(
      "Strowell",
      "reference",
      "assets/product-size/Strowell.jpg",
    );

    expect(
      ensureStyleReferences(
        [],
        [front, strowell, size, other],
        "Memowell poster\nmake the headline larger",
        true,
      ).map((asset) => asset.name),
    ).toEqual(["Memowell"]);
  });

  it("uses knowledge assets/references boards and the text-panel halo by default", () => {
    const memowell = skillAsset("memowell-front", "product", "assets/products/memowell-front.png");
    const library = [
      memowell,
      skillAsset(
        "type-and-logo-scale-reference",
        "reference",
        "assets/references/type-and-logo-scale-reference.jpg",
      ),
      skillAsset(
        "canonical-panel-reference-01",
        "pattern",
        "assets/panels/canonical/canonical-panel-reference-01.jpg",
      ),
      skillAsset("memowell-panel", "pattern", "assets/panels/product/memowell-panel.png"),
    ];

    expect(
      ensureStyleReferences([memowell], library, "Memowell poster").map((asset) => asset.name),
    ).toEqual([
      "memowell-front",
      "type-and-logo-scale-reference",
      "canonical-panel-reference-01",
    ]);
    expect(
      ensureStyleReferences([memowell], library, "Memowell pattern poster").map(
        (asset) => asset.name,
      ),
    ).toEqual([
      "memowell-front",
      "memowell-panel",
      "type-and-logo-scale-reference",
      "canonical-panel-reference-01",
    ]);
  });

  it("locks the translucent text-panel halo into the generation prompt", () => {
    const lock = chosenGenerationLock(
      "Memowell poster",
      [
        { id: "memowell-front", role: "product" },
        { id: "type-and-logo-scale-reference", role: "pattern" },
        { id: "canonical-panel-reference-01", role: "pattern" },
      ],
      "Memowell poster",
    );

    expect(lock).toContain("translucent organic text-panel halo");
    expect(lock).toContain("Do not omit the panel halo behind the text");
    expect(
      chosenGenerationLock("Memowell poster", [
        { id: "memowell-front", role: "product" },
        { id: "memowell-panel-shape", role: "reference" },
      ]),
    ).toContain(
      "Panel curve: @memowell-panel-shape. Follow the publication panel appearance. The text panel must use this exact curved silhouette, orientation, and proportions.",
    );
  });

  it("sends only the chosen product panel curve", () => {
    const memowell = skillAsset("memowell", "product", "assets/products/memowell.png");
    const library = [
      memowell,
      skillAsset(
        "memowell-panel-shape",
        "reference",
        "assets/panels/shape-templates/memowell-panel-shape.svg",
      ),
      skillAsset(
        "strowell-panel-shape",
        "reference",
        "assets/panels/shape-templates/strowell-panel-shape.svg",
      ),
      skillAsset("memowell-logo", "logo", "assets/brand/memowell-logo.png"),
    ];

    expect(
      ensureStyleReferences([memowell], library, "Memowell poster").map(
        (asset) => asset.name,
      ),
    ).toEqual(["memowell", "memowell-panel-shape"]);
    expect(
      orderGenerationReferences({
        brand: [
          { id: "memowell-logo", role: "logo" },
          { id: "memowell", role: "product" },
          { id: "memowell-panel-shape", role: "reference" },
        ],
        limit: 2,
      }).map((item) => item.id),
    ).toEqual(["memowell", "memowell-panel-shape"]);
  });

  it("keeps registered character locks while allowing other distinct people", () => {
    const lock = chosenGenerationLock("dr and patients", [
      { id: "dr", role: "character" },
    ]);

    expect(lock).toContain("Include only these characters: @dr.");
    expect(lock).toContain("Do not include any other registered character.");
    expect(lock).toContain("Every other person is a different individual");
    expect(lock).not.toContain("Do not include any other character.");
  });

  it("drops long redundant lock lines so the assembled prompt stays in budget", () => {
    const brief = `Instagram Story poster for Strowell. ${"Scene detail. ".repeat(220)}`;
    const lock = [
      "Include only these characters: @dr. Do not include any other registered character.",
      "Include only these products: @strowell. Do not include any other product.",
      productFidelityLock,
      textPanelFidelityLock,
    ].join("\n");

    const assembled = assembleGenerationPrompt({
      presented: brief,
      lock,
      budget: 3600,
    });

    expect(assembled.length).toBeLessThanOrEqual(3600);
    expect(assembled.startsWith(productPhotoLock)).toBe(true);
    expect(assembled).toContain("Include only these characters: @dr.");
    expect(assembled).toContain("Include only these products: @strowell.");
    expect(assembled).not.toContain(productFidelityLock);
  });

  it("sends the product front and its icon before the back and the parent logo", () => {
    const ordered = orderGenerationReferences({
      brand: [
        { id: "memowell-back", role: "product" },
        { id: "kondor-logo", role: "logo" },
        { id: "memowell-panel", role: "pattern" },
        { id: "memowell-icon", role: "logo" },
        { id: "memowell-front", role: "product" },
      ],
      limit: 4,
    });

    expect(ordered.map((item) => item.id)).toEqual([
      "memowell-front",
      "memowell-icon",
      "kondor-logo",
      "memowell-panel",
    ]);
  });

  it("keeps the product size sample with the product when the reference limit is tight", () => {
    const ordered = orderGenerationReferences({
      brand: [
        { id: "memowell-icon", role: "logo" },
        { id: "product-size", role: "reference", sample: "product-size" },
        { id: "memowell-front", role: "product" },
        { id: "kondor-logo", role: "logo" },
      ],
      limit: 2,
    });

    expect(ordered.map((item) => item.id)).toEqual([
      "memowell-front",
      "product-size",
    ]);
  });

  it("keeps any brand's house logo and canonical panel when size samples would fill the list", () => {
    const ordered = orderGenerationReferences({
      brand: [
        { id: "bottle-front", role: "product" },
        { id: "bottle-size-1", role: "reference", sample: "product-size" },
        { id: "bottle-size-2", role: "reference", sample: "product-size" },
        { id: "bottle-size-3", role: "reference", sample: "product-size" },
        { id: "bottle-size-4", role: "reference", sample: "product-size" },
        { id: "bottle-logo", role: "logo" },
        { id: "north-logo", role: "logo" },
        { id: "canonical-panel-reference-01", role: "reference" },
        { id: "bottle-panel-shape", role: "reference" },
      ],
      limit: 6,
    });

    expect(ordered.map((item) => item.id)).toEqual([
      "bottle-front",
      "bottle-size-1",
      "bottle-size-2",
      "bottle-size-3",
      "north-logo",
      "canonical-panel-reference-01",
    ]);
  });

  it("keeps the product size sample when an edit fills the reference limit", () => {
    const ordered = orderGenerationReferences({
      brand: [
        { id: "memowell-panel-shape", role: "reference" },
        { id: "product-size", role: "reference", sample: "product-size" },
        { id: "memowell-front", role: "product" },
        { id: "kondor-logo", role: "logo" },
      ],
      edit: { id: "current-image", role: "reference" },
      limit: 3,
    });

    expect(ordered.map((item) => item.id)).toEqual([
      "current-image",
      "memowell-front",
      "product-size",
    ]);
  });
});

describe("vip skill prompt", () => {
  it("keeps Brand Brain on the general line", () => {
    expect(getAgentSystemPrompt("IMAGE_GENERATOR")).toContain(
      "embed Brand Brain visual facts from the feed",
    );
    expect(getAgentSystemPrompt("IMAGE_GENERATOR", "# VIP", "vip")).toContain(
      "Do not use Brand Brain.",
    );
    expect(getAgentSystemPrompt("IMAGE_GENERATOR", "# VIP", "vip")).not.toContain(
      "embed Brand Brain visual facts from the feed",
    );
  });

  it("reads the brand studio files a plugin skill.md points to", () => {
    const prompt = composeVipSkillPrompt({
      service: "kondor-image-generator",
      body: "Read the package.",
      agentKey: "SKILLS_PLUGIN_KONDOR_IMAGE_GENERATOR",
    });

    expect(prompt).toContain("Kondor Pharma");
    expect(prompt).toContain("kondor-knowledge");
    expect(prompt).not.toContain("brand-generation-policy-1");
  });

  it("loads the json and linked knowledge the skill tells the runner to read", () => {
    const prompt = composeVipSkillPrompt({
      service: "kondor-image-generator",
      body: "Read the package.",
      agentKey: "SKILLS_KONDOR_NEW_HOZHI_KONDOR_IMAGE_GENERATOR",
    });

    expect(prompt).toContain("## ../kondor-knowledge/skill.md");
    expect(prompt).toContain("Kondor Pharma");
    expect(prompt).not.toContain("## ../references/generation-policy.json");
    expect(prompt).not.toContain("brand-generation-policy-1");
    expect(prompt).not.toContain("nutrition-and-stroke.md");
    expect(prompt).toContain(kondorCharacterPrompt);
    expect(prompt).not.toContain("When an image is required, start the reply with PROMPT:");
    expect(prompt).toContain("Icons:");
    expect(prompt).toContain("@memowell-icon");
    expect(prompt).toContain("Products:");
    expect(prompt).toContain("@memowell");
    expect(prompt).toContain("Fonts:");
    expect(prompt).toContain("@prompt");
    expect(prompt).toContain("@dubai");
  });

  it("keeps the campaign skill on its own rules", () => {
    const prompt = composeVipSkillPrompt({
      service: "kondor-campaign",
      body: [
        "Campaign owns objectives, diagnosis/insight, strategy, messages, activation and measurement.",
        "All image/video generation uses kondor-image-generator.",
        "Brand skills you can call by name: Graphic Designer.",
        "When an image is required, start the reply with PROMPT: and one production prompt.",
      ].join("\n\n"),
      agentKey: "SKILLS_KONDOR_NEW_KONDOR_CAMPAIGN",
    });

    expect(prompt).toContain("language the user is using");
    expect(prompt).toContain("Campaign owns objectives");
    expect(prompt).not.toContain("مخاطب اصلی این تصویر");
    expect(prompt).not.toContain("این تصویر برای کدام محصول");
    expect(prompt).toContain("kondor-image-generator");
    expect(prompt).toContain(kondorCharacterPrompt);
    expect(prompt).not.toContain("When an image is required, start the reply with PROMPT:");
    expect(prompt).toContain("Creative/Storytelling");
    expect(prompt).toContain("one question per reply");
    expect(prompt).not.toContain("brand-generation-policy-1");
    expect(prompt).not.toContain("Execute accepted image briefs");
  });

  it("keeps the copywriter on the request instead of another skill's work", () => {
    const prompt = composeVipSkillPrompt({
      service: "kondor-copywriter",
      body: "Supply scoped brand-rule advice. Do not select final copy.",
      agentKey: "SKILLS_PLUGIN_KONDOR_COPYWRITER",
    });

    expect(prompt).toContain("A copywriter writes the copy");
    expect(prompt).toContain("Do not switch to a different product");
    expect(prompt).not.toContain("مخاطب اصلی این تصویر");
    expect(prompt).not.toContain("Ask every unanswered required input");
  });
});
