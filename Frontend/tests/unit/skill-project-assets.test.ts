import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  buildSkillProjectRosterBlock,
  listSkillProjectAssets,
  listSkillProjectAssetsForBrand,
  resolveSkillProjectForBrand,
  selectSkillProjectAssetsForMentions,
  slugifySkillProjectKey,
  writeSkillProjectPackage,
} from "@/features/agents/skills/project-assets";
import {
  buildBrandImageReferenceInstructions,
  formatBrandVisualRoster,
} from "@/features/brand-assets/generation";

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

const roots: string[] = [];

function makeProjectRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "skill-projects-"));
  roots.push(root);
  return root;
}

function writeAsset(
  root: string,
  projectKey: string,
  kind: "characters" | "patterns" | "references",
  fileName: string,
) {
  const folder = path.join(root, projectKey, kind);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, fileName), PNG_1X1);
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

describe("skill project visual files", () => {
  it("slugifies brand names for project folders", () => {
    expect(slugifySkillProjectKey("Vantori Tea")).toBe("vantori-tea");
    expect(slugifySkillProjectKey("  Northstar Coffee Lab ")).toBe(
      "northstar-coffee-lab",
    );
  });

  it("resolves the Brand Brain brand to its project folder and ignores templates", () => {
    const root = makeProjectRoot();
    fs.mkdirSync(path.join(root, "_template", "characters"), { recursive: true });
    fs.mkdirSync(path.join(root, "vantori-tea"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "vantori-tea", "project.json"),
      JSON.stringify({
        name: "Vantori",
        brandNames: ["Vantori Tea"],
        aliases: ["vantori"],
      }),
    );

    expect(resolveSkillProjectForBrand("Vantori Tea", root)?.key).toBe(
      "vantori-tea",
    );
    expect(resolveSkillProjectForBrand("Vantori", root)?.key).toBe("vantori-tea");
    expect(resolveSkillProjectForBrand("Other Brand", root)).toBeNull();
  });

  it("selects only @mentioned files from the assigned project", () => {
    const root = makeProjectRoot();
    writeAsset(root, "vantori-tea", "characters", "Amara.png");
    writeAsset(root, "vantori-tea", "characters", "style.png");
    writeAsset(root, "vantori-tea", "patterns", "BrandPattern.webp");
    writeAsset(root, "vantori-tea", "references", "KitchenMood.jpg");
    writeAsset(root, "other-brand", "characters", "Hero.png");

    const assets = listSkillProjectAssetsForBrand("Vantori Tea", root);
    expect(assets.map((asset) => `${asset.kind}:${asset.name}`).sort()).toEqual([
      "character:Amara",
      "pattern:BrandPattern",
      "reference:KitchenMood",
    ]);

    expect(
      selectSkillProjectAssetsForMentions(
        assets,
        "Film @Amara in @KitchenMood with @style light. Email art@brand.com.",
      ).map((asset) => asset.name),
    ).toEqual(["Amara", "KitchenMood"]);
    expect(
      selectSkillProjectAssetsForMentions(assets, "A cinematic lobby scene"),
    ).toEqual([]);
    expect(
      selectSkillProjectAssetsForMentions(
        assets,
        "sofia and Amara in a cafe",
      ).map((asset) => asset.name),
    ).toEqual(["Amara"]);
  });

  it("reads assets/logo, assets/pattern, and assets/product by folder name", () => {
    const root = makeProjectRoot();
    const previous = process.env.SKILL_PROJECTS_ROOT;
    process.env.SKILL_PROJECTS_ROOT = root;
    try {
      writeSkillProjectPackage({
        name: "Vantori Tea",
        files: [
          { path: "assets/logo/BlueMark.png", bytes: PNG_1X1 },
          { path: "assets/pattern/Tile.png", bytes: PNG_1X1 },
          { path: "assets/product/Soda.png", bytes: PNG_1X1 },
          { path: "assets/packaging/SoftPack.png", bytes: PNG_1X1 },
          { path: "assets/mood.jpg", bytes: PNG_1X1 },
        ],
      });

      expect(fs.existsSync(path.join(root, "vantori-tea", "assets/logo/BlueMark.png"))).toBe(
        true,
      );
      expect(
        listSkillProjectAssets("vantori-tea", root).map(
          (asset) => `${asset.kind}:${asset.name}`,
        ),
      ).toEqual([
        "logo:BlueMark",
        "reference:mood",
        "product:Soda",
        "product:SoftPack",
        "pattern:Tile",
      ]);
    } finally {
      if (previous === undefined) delete process.env.SKILL_PROJECTS_ROOT;
      else process.env.SKILL_PROJECTS_ROOT = previous;
    }
  });

  it("lists @tags in the Brand Brain roster for the assigned project only", () => {
    const root = makeProjectRoot();
    writeAsset(root, "vantori-tea", "characters", "Amara.png");
    writeAsset(root, "other-brand", "characters", "Hero.png");

    const roster = buildSkillProjectRosterBlock("Vantori Tea", root);
    expect(roster).toContain("@Amara");
    expect(roster).toContain("do not ask which character, product, or pattern");
    expect(roster).not.toContain("@Hero");
    expect(buildSkillProjectRosterBlock("Missing Brand", root)).toBe("");
  });
});

describe("brand visual roster feed", () => {
  it("lists named characters, patterns, and products so skills do not ask for them", () => {
    const roster = formatBrandVisualRoster({
      characters: [
        {
          name: "Sofia",
          prompt_hint: "cafe regular",
          trigger_terms: ["sophia"],
        },
      ],
      patterns: [{ name: "Tile", prompt_hint: "saffron motif" }],
      products: [{ name: "Bottle", sku: "SKU-1", prompt_hint: "glass pack" }],
    });

    expect(roster).toContain("@Sofia (cafe regular; also: sophia)");
    expect(roster).toContain("@Tile (saffron motif)");
    expect(roster).toContain("@Bottle (SKU SKU-1; glass pack)");
    expect(roster).toContain("do not ask which character, product, or pattern");
  });
});

describe("brand visual reference instructions", () => {
  it("treats general project references as mood or environment constraints", () => {
    const instructions = buildBrandImageReferenceInstructions([
      {
        role: "reference",
        name: "KitchenMood",
        mimeType: "image/jpeg",
        base64: "S0lUQ0hFTg==",
        promptHint: null,
      },
    ]);

    expect(instructions).toContain("KitchenMood");
    expect(instructions).toContain("composition, lighting, environment, or mood");
    expect(instructions).not.toContain("official brand character");
  });
});
