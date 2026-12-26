import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  listActivityEvents,
  recordActivity,
  resetActivityLogStore,
} from "@/lib/activity-log/store";

const directories: string[] = [];

afterEach(() => {
  resetActivityLogStore();
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

function useTempDatabase() {
  const directory = mkdtempSync(path.join(os.tmpdir(), "bextudio-activity-"));
  directories.push(directory);
  process.env.ACTIVITY_LOG_DATABASE_PATH = path.join(
    directory,
    "activity-log.sqlite",
  );
  resetActivityLogStore();
}

describe("activity log database", () => {
  it("stores a login and a questionnaire step apart from the app database", () => {
    useTempDatabase();

    expect(
      recordActivity({
        event: "user_login",
        area: "login",
        userId: "user-1",
        userEmail: "owner@brand.test",
        brandId: "brand-1",
        brandName: "Kondor",
        stepKey: "login",
        stepLabel: "Signed in",
      }),
    ).toBe(true);
    expect(
      recordActivity({
        event: "questionnaire_step",
        area: "questionnaire",
        userId: "user-1",
        userEmail: "owner@brand.test",
        brandId: "brand-1",
        brandName: "Kondor",
        stepKey: "market/audience",
        stepLabel: "Market: Who is the audience?",
        detail: { sessionId: "session-1", questionId: "question-1" },
      }),
    ).toBe(true);

    const page = listActivityEvents({});
    expect(page.events.map((event) => event.stepLabel)).toEqual([
      "Market: Who is the audience?",
      "Signed in",
    ]);
    expect(page.events[1]).toMatchObject({
      event: "user_login",
      userEmail: "owner@brand.test",
      brandName: "Kondor",
    });
    expect(page.events[0]?.detail).toMatchObject({ questionId: "question-1" });

    const filtered = listActivityEvents({ query: "kondor", area: "login" });
    expect(filtered.events).toHaveLength(1);
    expect(filtered.events[0]?.stepLabel).toBe("Signed in");
  });
});
