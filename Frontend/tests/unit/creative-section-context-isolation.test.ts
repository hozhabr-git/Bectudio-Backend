import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const actions = readFileSync(
  join(
    process.cwd(),
    "features",
    "campaign-studio",
    "creative-ideation",
    "actions.ts",
  ),
  "utf8",
);

function actionBody(name: string) {
  const start = actions.indexOf(`export async function ${name}`);
  const next = actions.indexOf("export async function", start + 1);
  return actions.slice(start, next === -1 ? undefined : next);
}

describe("Creative Strategy section context isolation", () => {
  it("does not keep a hidden upstream dependency map", () => {
    expect(actions).not.toContain("CREATIVE_EVALUATOR_UPSTREAM_SECTION_KEYS");
    expect(actions).not.toContain("approvedUpstreamDirectionContext");
    expect(actions).not.toContain("evaluator-upstream-context");
  });

  it("keeps each Brainstorm run scoped to its own Section", () => {
    const brainstorm = actionBody("brainstormCreativeSectionAction");

    expect(brainstorm).toContain("sectionKey: input.sectionKey");
    expect(brainstorm).toContain('draftContext: ""');
    expect(brainstorm).not.toContain("workspace.sections,");
    expect(brainstorm).not.toContain(
      "workspace.approvedDirectionsBySection,",
    );
  });

  it("keeps local evaluation isolated while preserving whole-Snapshot evaluation", () => {
    const evaluate = actionBody("evaluateCreativeBriefAction");

    expect(evaluate).toContain('draftContext: ""');
    expect(evaluate).toContain("foundationSnapshot!.content");
    expect(evaluate).not.toContain("approvedUpstreamDirectionContext");
  });
});
