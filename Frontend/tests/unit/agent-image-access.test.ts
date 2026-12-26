import { describe, expect, it } from "vitest";

import {
  agentImageThumbnailPath,
  agentVideoThumbnailPath,
  chunkMediaPaths,
  extractEditImagePath,
  filterOwnedAgentImagePaths,
  filterOwnedAgentMediaPaths,
  parseOwnedAgentMediaPath,
} from "@/features/agents/runs/schema";

// Guards the cross-tenant IDOR fix: resolveAgentImageUrlsAction signs only the
// paths this helper returns, so it must never let a path from another brand
// through. Agent images live at `${brandId}/${runId}/${index}.png`.
describe("filterOwnedAgentImagePaths", () => {
  const brandA = "11111111-1111-1111-1111-111111111111";
  const brandB = "22222222-2222-2222-2222-222222222222";

  it("keeps only paths under the caller's own brand", () => {
    const result = filterOwnedAgentImagePaths(
      [
        `${brandA}/run-1/0.png`,
        `${brandB}/run-9/0.png`, // another brand — must be dropped
        `${brandA}/run-1/1.png`,
      ],
      brandA,
    );

    expect(result).toEqual([`${brandA}/run-1/0.png`, `${brandA}/run-1/1.png`]);
  });

  it("returns nothing when the caller has no resolved brand", () => {
    expect(filterOwnedAgentImagePaths([`${brandA}/run-1/0.png`], null)).toEqual(
      [],
    );
  });

  it("rejects traversal and prefix look-alikes", () => {
    expect(
      filterOwnedAgentImagePaths(
        [
          `../${brandB}/run-1/0.png`,
          `${brandA}-evil/run-1/0.png`,
          `${brandA}extra/run-1/0.png`,
          "0.png", // no brand segment
        ],
        brandA,
      ),
    ).toEqual([]);
  });

  it("caps the number of returned paths at the limit", () => {
    const paths = Array.from(
      { length: 12 },
      (_, i) => `${brandA}/run-1/${i}.png`,
    );
    expect(filterOwnedAgentImagePaths(paths, brandA)).toHaveLength(8);
    expect(filterOwnedAgentImagePaths(paths, brandA, 3)).toHaveLength(3);
  });
});

describe("parseOwnedAgentMediaPath", () => {
  const brandA = "11111111-1111-1111-1111-111111111111";
  const runId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";

  it("accepts owned image, video, document, and publication paths", () => {
    expect(parseOwnedAgentMediaPath(`${brandA}/${runId}/0.png`, brandA)).toEqual(
      {
        brandId: brandA,
        runId,
        fileName: "0.png",
      },
    );
    expect(parseOwnedAgentMediaPath(`${brandA}/${runId}/1.mp4`, brandA)).toEqual(
      {
        brandId: brandA,
        runId,
        fileName: "1.mp4",
      },
    );
    expect(
      parseOwnedAgentMediaPath(`${brandA}/${runId}/0.thumb.jpg`, brandA),
    ).toEqual({
      brandId: brandA,
      runId,
      fileName: "0.thumb.jpg",
    });
    expect(
      parseOwnedAgentMediaPath(`${brandA}/${runId}/0.video.thumb.jpg`, brandA),
    ).toEqual({
      brandId: brandA,
      runId,
      fileName: "0.video.thumb.jpg",
    });
    expect(
      parseOwnedAgentMediaPath(`${brandA}/${runId}/document.html`, brandA),
    ).toEqual({
      brandId: brandA,
      runId,
      fileName: "document.html",
    });
    expect(
      parseOwnedAgentMediaPath(`${brandA}/${runId}/brochure.pdf`, brandA),
    ).toEqual({
      brandId: brandA,
      runId,
      fileName: "brochure.pdf",
    });
  });

  it("maps a full image path to its list thumbnail path", () => {
    expect(agentImageThumbnailPath(`${brandA}/${runId}/0.png`)).toBe(
      `${brandA}/${runId}/0.thumb.jpg`,
    );
    expect(agentImageThumbnailPath(`${brandA}/${runId}/0.jpg`)).toBe(
      `${brandA}/${runId}/0.thumb.jpg`,
    );
    expect(parseOwnedAgentMediaPath(`${brandA}/${runId}/0.jpg`, brandA)?.fileName).toBe(
      "0.jpg",
    );
    expect(agentImageThumbnailPath(`${brandA}/${runId}/0.thumb.jpg`)).toBeNull();
    expect(agentVideoThumbnailPath(`${brandA}/${runId}/0.mp4`)).toBe(
      `${brandA}/${runId}/0.video.thumb.jpg`,
    );
  });

  it("rejects traversal, other brands, and non-uuid runs", () => {
    const brandB = "22222222-2222-2222-2222-222222222222";
    expect(parseOwnedAgentMediaPath(`${brandA}/run-1/0.png`, brandA)).toBeNull();
    expect(
      parseOwnedAgentMediaPath(`../${brandA}/${runId}/0.png`, brandA),
    ).toBeNull();
    expect(
      parseOwnedAgentMediaPath(`${brandB}/${runId}/0.png`, brandA),
    ).toBeNull();
    expect(
      parseOwnedAgentMediaPath(`${brandA}/${runId}/note.txt`, brandA),
    ).toBeNull();
    expect(parseOwnedAgentMediaPath(`${brandA}/${runId}/0.png`, null)).toBeNull();
  });
});

describe("filterOwnedAgentMediaPaths", () => {
  it("keeps only owned uuid media paths", () => {
    const brandA = "11111111-1111-1111-1111-111111111111";
    const brandB = "22222222-2222-2222-2222-222222222222";
    const runA = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
    const runB = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";

    expect(
      filterOwnedAgentMediaPaths(
        [
          `${brandA}/${runA}/0.png`,
          `${brandB}/${runB}/0.mp4`,
          `${brandA}/run-1/0.png`,
        ],
        brandA,
      ),
    ).toEqual([`${brandA}/${runA}/0.png`]);
  });

  it("keeps later history files when the list is longer than one signing batch", () => {
    const brandA = "11111111-1111-1111-1111-111111111111";
    const paths = Array.from({ length: 41 }, (_, index) => {
      const run = `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
      return `${brandA}/${run}/0.jpg`;
    });
    expect(chunkMediaPaths(paths).flat()).toEqual(paths);
    expect(chunkMediaPaths(paths)).toHaveLength(2);
    expect(
      filterOwnedAgentMediaPaths(paths, brandA, paths.length),
    ).toEqual(paths);
  });
});

describe("extractEditImagePath", () => {
  it("reads the picture stored with an edit message", () => {
    const path = "11111111-1111-1111-1111-111111111111/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/0.jpg";
    expect(extractEditImagePath({ edit_image_path: path })).toBe(path);
    expect(extractEditImagePath({ edit_image_path: "../secret" })).toBe("");
    expect(extractEditImagePath({})).toBe("");
  });
});
