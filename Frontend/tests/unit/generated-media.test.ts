import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { imageEditPrompt } from "@/features/agents/skill-services/question-resolution";
import { extractOutputMediaPrompt, extractPromptExcerpt } from "@/features/agents/runs/schema";
import { annotateImageRegions } from "@/features/agents/runs/region-edit-image";
import {
  composeImageRegionEditRequest,
  GENERATED_MEDIA_PAGE_SIZE,
  pageGeneratedMediaItems,
  parseImageEditRegions,
  promptForRegionEdit,
} from "@/features/agents/runs/region-edit";

describe("generated media pages", () => {
  it("reads the stored generation prompt from run output", () => {
    expect(
      extractOutputMediaPrompt({
        image_prompt: "A Memowell poster with English headline.",
        image_paths: ["brand/run/0.png"],
      }),
    ).toBe("A Memowell poster with English headline.");
    expect(
      extractOutputMediaPrompt({
        video_prompt: "A clinic walkthrough in daylight.",
        video_paths: ["brand/run/0.mp4"],
      }),
    ).toBe("A clinic walkthrough in daylight.");
  });

  it("keeps five items on a page and puts pins first", () => {
    const items = [0, 1, 2, 3, 4, 5, 6].map((index) => ({
      runId: `run-${index}`,
      path: `path-${index}`,
      type: "image" as const,
      createdAt: `2026-05-18T08:0${index}:00.000Z`,
      pinned: index === 6,
      pinnedAt: index === 6 ? "2026-05-18T09:00:00.000Z" : null,
    }));

    const page = pageGeneratedMediaItems(items, 1);

    expect(GENERATED_MEDIA_PAGE_SIZE).toBe(5);
    expect(page.items).toHaveLength(5);
    expect(page.items[0]?.path).toBe("path-6");
    expect(page.totalCount).toBe(7);
    expect(page.hasNextPage).toBe(true);
    expect(pageGeneratedMediaItems(items, 2).items.map((item) => item.path)).toEqual([
      "path-1",
      "path-0",
    ]);
  });
});

describe("image region edits", () => {
  it("names the commented area in the edit prompt", () => {
    const regions = parseImageEditRegions(
      JSON.stringify([
        { x: 0.12, y: 0.2, comment: "make the hat red" },
        { x: 2, y: 0.2, comment: "ignore" },
        { x: 0.8, y: 0.9, comment: "   " },
      ]),
    );
    const prompt = promptForRegionEdit("Edit the marked areas.", regions);
    const editPrompt = imageEditPrompt(prompt);

    expect(regions).toEqual([
      { x: 0.12, y: 0.2, comment: "make the hat red" },
    ]);
    expect(prompt).toContain(
      "top left of the picture, about 12% from the left and 20% from the top",
    );
    const drawn = promptForRegionEdit("", [
      { x: 0.2, y: 0.2, width: 0.5, height: 0.5, comment: "make the sky red" },
    ]);
    expect(drawn).toContain("outlined area from 20% to 70% across");
    expect(prompt).toContain("marked 1: make the hat red");
    expect(prompt).toContain("must not appear in the result");
    expect(editPrompt).toContain("top left of the picture");
    expect(editPrompt).toContain("exact title and description");
    expect(composeImageRegionEditRequest(regions, "keep the logo")).toContain(
      "Also apply this note: keep the logo",
    );
  });

  it("draws numbered marks onto the picture that will be regenerated", async () => {
    const source = await sharp({
      create: {
        width: 40,
        height: 30,
        channels: 3,
        background: { r: 10, g: 20, b: 30 },
      },
    })
      .png()
      .toBuffer();

    const marked = await annotateImageRegions(source, [
      { x: 0.25, y: 0.5, comment: "change this" },
    ]);
    const metadata = await sharp(marked).metadata();

    expect(metadata.width).toBe(40);
    expect(metadata.height).toBe(30);
    expect(marked.equals(source)).toBe(false);
  });

  it("hides a generation follow-up that repeats the message already on the sheet", () => {
    expect(
      extractPromptExcerpt({
        prompt: "شعار 1",
        prompt_hidden: true,
      }),
    ).toBe("");
    expect(extractPromptExcerpt({ prompt: "شعار 1" })).toBe("شعار 1");
    expect(
      extractPromptExcerpt({
        prompt:
          "تایید\n\nAttached image @chat-reference (kondor-2.jpeg). Use it as a reference.",
      }),
    ).toBe("تایید");
  });
});

describe("generated media migration", () => {
  const migration = readFileSync(
    resolve(
      process.cwd(),
      "supabase/migrations/20261102123000_agent_generated_media_pins.sql",
    ),
    "utf8",
  );

  it("pages media in the database and sorts pins first", () => {
    expect(migration).toContain("create table if not exists public.agent_generated_media_pins");
    expect(migration).toContain("function public.list_agent_generated_media");
    expect(migration).toContain("(pin.storage_path is not null) desc");
    expect(migration).toContain("pin.pinned_at desc nulls last");
    expect(migration).toContain("limit (select lim from bounds)");
    expect(migration).toContain("grant execute on function public.list_agent_generated_media");
  });

  it("keeps generated history on the brand member who created it", () => {
    const migration = readFileSync(
      resolve(
        process.cwd(),
        "supabase/migrations/20261214110000_agent_history_per_user.sql",
      ),
      "utf8",
    );
    expect(migration).toContain("p_user_id uuid default null");
    expect(migration).toContain("run.user_id = p_user_id");
    expect(migration).toContain(
      "grant execute on function public.list_agent_generated_media(uuid, uuid, integer, integer, uuid)",
    );
  });
});
