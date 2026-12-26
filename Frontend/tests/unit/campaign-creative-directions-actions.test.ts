import { readFileSync } from "node:fs";
import { join } from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/campaign-studio/access", () => ({
  requireCampaignStudioPilotUser: vi.fn(),
}));
vi.mock("@/features/campaign-studio/creative-ideation/services", () => ({
  getCreativeIdeationWorkspace: vi.fn(),
  hasReadyCreativeFoundationSnapshot: vi.fn(),
  requireEditableCreativeBrief: vi.fn(),
}));
vi.mock("@/lib/logging/server", () => ({ logServerError: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
import {
  approveCreativeDirectionAction,
  developCopilotDirectionAction,
  saveCopilotDirectionAction,
} from "@/features/campaign-studio/creative-ideation/direction-actions";
import { requireEditableCreativeBrief } from "@/features/campaign-studio/creative-ideation/services";
import { createAdminClient } from "@/lib/supabase/admin";

const source = (name: string) =>
  readFileSync(
    join(
      process.cwd(),
      "features",
      "campaign-studio",
      "creative-ideation",
      name,
    ),
    "utf8",
  );

const actions = source("direction-actions.ts");
const agentActions = source("actions.ts");
const services = source("services.ts");
const workspace = source(
  join("components", "CreativeIdeationWorkspace.tsx"),
);

const actionBody = (actionName: string) => {
  const start = actions.indexOf(`export async function ${actionName}`);
  const next = actions.indexOf("export async function", start + 1);
  return actions.slice(start, next === -1 ? undefined : next);
};

const campaignId = "11111111-1111-4111-8111-111111111111";
const briefId = "22222222-2222-4222-8222-222222222222";
const profileId = "33333333-3333-4333-8333-333333333333";
const threadId = "44444444-4444-4444-8444-444444444444";
const assistantMessageId = "55555555-5555-4555-8555-555555555555";
const approvedDirectionId = "66666666-6666-4666-8666-666666666666";
const savedDirectionId = "77777777-7777-4777-8777-777777777777";
const agentRunId = "88888888-8888-4888-8888-888888888888";
const brainBuildId = "99999999-9999-4999-8999-999999999999";
const timestamp = "2026-08-09T12:00:00.000Z";

type TestDirectionRow = {
  id: string;
  creative_brief_id: string;
  section_key: string;
  title: string | null;
  content: string;
  origin: "USER" | "COPILOT";
  approved_at?: string | null;
  approved_by?: string | null;
  development_state?: "EXPLORED" | "REFINED";
  is_selected?: boolean;
  source_message_id: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

let testState: {
  directions: TestDirectionRow[];
  sectionContent: string;
  thread: Record<string, unknown>;
  message: Record<string, unknown>;
  agentRun: Record<string, unknown>;
  currentRule: Record<string, unknown>;
  legacyDirectionSchema: boolean;
  directionWriteAttempts: number;
  readinessError: boolean;
};

const resetTestState = () => {
  testState = {
    directions: [
      {
        id: approvedDirectionId,
        creative_brief_id: briefId,
        section_key: "BIG_IDEA",
        title: "Approved direction",
        content: "Existing human direction",
        origin: "USER",
        approved_at: timestamp,
        approved_by: profileId,
        source_message_id: null,
        created_by: profileId,
        created_at: timestamp,
        updated_at: timestamp,
      },
    ],
    sectionContent: "Existing human direction",
    thread: {
      id: threadId,
      creative_brief_id: briefId,
      section_key: "BIG_IDEA",
      agent_kind: "BRAINSTORMER",
    },
    message: {
      id: assistantMessageId,
      thread_id: threadId,
      role: "ASSISTANT",
      content: "Persisted assistant proposal",
      sources: [{ fileId: "file_strategy", filename: "strategy.pdf", score: 0.9 }],
      agent_run_id: agentRunId,
      archived_at: null,
    },
    agentRun: {
      id: agentRunId,
      campaign_pilot_id: campaignId,
      creative_brief_id: briefId,
      agent_kind: "BRAINSTORMER",
      brain_build_id: brainBuildId,
      campaign_vector_store_id: "vs_campaign",
      rule_version: "creative-foundation-v2",
      rule_content_hash: "rule-hash",
      evidence_status: "SUFFICIENT",
      evidence_refs: [{ fileId: "file_strategy", filename: "strategy.pdf", score: 0.9 }],
      status: "COMPLETED",
    },
    currentRule: {
      version: "creative-foundation-v2",
      content_hash: "rule-hash",
      is_current: true,
    },
    legacyDirectionSchema: false,
    directionWriteAttempts: 0,
    readinessError: false,
  };
};

class FakeQuery {
  private filters: Array<[string, unknown]> = [];
  private upsertValue: Record<string, unknown> | null = null;
  private ignoreDuplicates = false;

  constructor(private readonly table: string) {}

  select() {
    return this;
  }

  eq(column: string, value: unknown) {
    this.filters.push([column, value]);
    return this;
  }

  is(column: string, value: unknown) {
    this.filters.push([column, value]);
    return this;
  }

  upsert(
    value: Record<string, unknown>,
    options: { ignoreDuplicates?: boolean },
  ) {
    this.upsertValue = value;
    this.ignoreDuplicates = options.ignoreDuplicates === true;
    return this;
  }

  insert(value: Record<string, unknown>) {
    this.upsertValue = value;
    this.ignoreDuplicates = false;
    return this;
  }

  async single() {
    return this.execute(false);
  }

  async maybeSingle() {
    return this.execute(true);
  }

  private rows() {
    if (this.table === "campaign_creative_directions") {
      return testState.directions as Array<Record<string, unknown>>;
    }
    if (this.table === "campaign_creative_threads") {
      return [testState.thread];
    }
    if (this.table === "campaign_creative_messages") {
      return [testState.message];
    }
    if (this.table === "campaign_creative_agent_runs") {
      return [testState.agentRun];
    }
    if (this.table === "campaign_creative_foundation_rule_versions") {
      return [testState.currentRule];
    }
    return [];
  }

  private matches(row: Record<string, unknown>) {
    return this.filters.every(([column, value]) => row[column] === value);
  }

  private execute(maybe: boolean) {
    if (this.upsertValue) {
      testState.directionWriteAttempts += 1;
      if (
        testState.legacyDirectionSchema &&
        !Object.hasOwn(this.upsertValue, "development_state")
      ) {
        return {
          data: null,
          error: {
            code: "23502",
            message:
              'null value in column "development_state" violates not-null constraint',
          },
        };
      }
      const sourceMessageId = this.upsertValue.source_message_id;
      const existing = testState.directions.find(
        (direction) => direction.source_message_id === sourceMessageId,
      );
      if (existing && this.ignoreDuplicates) {
        return { data: null, error: null };
      }
      const inserted = {
        ...this.upsertValue,
        id: savedDirectionId,
        ...(testState.legacyDirectionSchema
          ? {}
          : { approved_at: null, approved_by: null }),
        created_at: timestamp,
        updated_at: timestamp,
      } as TestDirectionRow;
      testState.directions.push(inserted);
      return { data: inserted, error: null };
    }

    const matches = this.rows().filter((row) => this.matches(row));
    if (matches.length === 1) {
      return { data: matches[0], error: null };
    }
    return {
      data: null,
      error: maybe ? null : new Error("Expected one row."),
    };
  }
}

const fakeAdmin = {
  from: (table: string) => new FakeQuery(table),
  rpc: async (name: string, input: Record<string, string | null>) => {
    if (name === "approve_campaign_creative_direction_atomic") {
      const approved = testState.directions.find(
        (direction) => direction.id === input.p_direction_id,
      );
      if (input.p_direction_id && !approved) {
        return { data: null, error: new Error("Not found.") };
      }
      for (const direction of testState.directions) {
        if (direction.section_key === input.p_section_key) {
          direction.approved_at = direction.id === approved?.id ? timestamp : null;
          direction.approved_by = direction.id === approved?.id ? profileId : null;
        }
      }
      testState.sectionContent = approved?.content ?? "";
      return { data: approved?.id ?? null, error: null };
    }

    if (name === "develop_campaign_creative_direction_atomic") {
      let direction = testState.directions.find(
        (item) => item.source_message_id === input.p_assistant_message_id,
      );
      if (!direction) {
        const inserted: TestDirectionRow = {
          id: savedDirectionId,
          creative_brief_id: String(input.p_creative_brief_id),
          section_key: String(input.p_section_key),
          title: null,
          content: String(testState.message.content),
          origin: "COPILOT",
          approved_at: null,
          approved_by: null,
          source_message_id: String(input.p_assistant_message_id),
          created_by: String(input.p_created_by),
          created_at: timestamp,
          updated_at: timestamp,
        };
        testState.directions.push(inserted);
        direction = inserted;
      }
      return { data: direction.id, error: null };
    }

    if (name === "mark_campaign_creative_direction_ready_atomic") {
      return testState.readinessError
        ? { data: null, error: new Error("Direction readiness could not be recorded.") }
        : {
            data: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            error: null,
          };
    }

    return { data: null, error: new Error("Unexpected RPC.") };
  },
};

const mockedRequireUser = vi.mocked(requireCampaignStudioPilotUser);
const mockedRequireBrief = vi.mocked(requireEditableCreativeBrief);
const mockedCreateAdminClient = vi.mocked(createAdminClient);

beforeEach(() => {
  resetTestState();
  mockedRequireUser.mockResolvedValue({
    profile: { id: profileId },
  } as never);
  mockedRequireBrief.mockResolvedValue({
    brief: { id: briefId },
    approvedDirectionsBySection: {},
    knowledgeSet: {
      brainBuildId,
      vectorStoreId: "vs_campaign",
    },
  } as never);
  mockedCreateAdminClient.mockReturnValue(fakeAdmin as never);
});

describe("Campaign Creative Direction services and actions", () => {
  it("loads the direction library independently from chat history", () => {
    expect(services).toContain('.from("campaign_creative_directions")');
    expect(services).toContain("directionsBySection");
    expect(services).toContain("approvedDirectionsBySection");
    expect(services).toContain("savedDirectionCountsBySection");
    expect(workspace).toContain(
      "const activeDirectionLibrary = localDirectionsBySection[activeKey] ?? [];",
    );
    expect(workspace).not.toContain(
      "const activeDirectionLibrary = useMemo<CreativeDirectionLibraryItem[]>",
    );
  });

  it("keeps USER and COPILOT persistence paths distinguishable", () => {
    const save = actionBody("saveCopilotDirectionAction");
    const addUser = actionBody("addUserCreativeDirectionAction");
    expect(actions).toContain('origin: "USER"');
    expect(actions).toContain('origin: "COPILOT"');
    expect(save).not.toContain("development_state");
    expect(save).not.toContain("is_selected");
    expect(addUser).not.toContain("development_state");
    expect(addUser).not.toContain("is_selected");
    expect(actions).toContain("export async function saveCopilotDirectionAction");
    expect(actions).not.toMatch(/openai|runCreativeBrainstormer|runCreativeEvaluator/i);
  });

  it("authorizes every write before service-role access", () => {
    for (const actionName of [
      "saveCopilotDirectionAction",
      "developCopilotDirectionAction",
      "addUserCreativeDirectionAction",
      "updateCreativeDirectionAction",
      "approveCreativeDirectionAction",
      "clearApprovedCreativeDirectionAction",
    ]) {
      const body = actionBody(actionName);
      expect(actions).toContain(`export async function ${actionName}`);
      expect(body.indexOf("requireCampaignStudioPilotUser")).toBeGreaterThan(-1);
      expect(body.indexOf("requireCampaignStudioPilotUser")).toBeLessThan(
        body.indexOf("createAdminClient"),
      );
    }
  });

  it("uses the working or approved direction as Copilot input and links Creative Notes", () => {
    expect(agentActions).toContain(
      "workspace.approvedDirectionsBySection[input.sectionKey]",
    );
    expect(agentActions).toContain("workingDirection?.content ??");
    expect(agentActions).toContain("creative_direction_id:");
    expect(agentActions).not.toContain("development_state");
    expect(agentActions).not.toContain("is_selected");
  });

  it("returns the persisted assistant message id for idempotent conversion", () => {
    expect(agentActions).toContain(
      '.select("id, role, content, sources, created_at")',
    );
    expect(agentActions).toContain("assistantMessageId: String(assistantMessage.id)");
    expect(workspace).toContain(
      "requestDevelopDirection(activeProposal.id)",
    );
  });

  it("saves a server-scoped Copilot proposal without approving it", () => {
    const sourceLookup = actions.slice(
      actions.indexOf("async function getCopilotSourceMessage"),
      actions.indexOf("export async function saveCopilotDirectionAction"),
    );
    const save = actionBody("saveCopilotDirectionAction");
    expect(sourceLookup).toContain('.from("campaign_creative_threads")');
    expect(sourceLookup).toContain('.eq("creative_brief_id", creativeBriefId)');
    expect(sourceLookup).toContain('.eq("section_key", sectionKey)');
    expect(sourceLookup).toContain('.eq("agent_kind", "BRAINSTORMER")');
    expect(sourceLookup).toContain('.from("campaign_creative_messages")');
    expect(sourceLookup).toContain('.eq("id", assistantMessageId)');
    expect(sourceLookup).toContain('.eq("role", "ASSISTANT")');
    expect(sourceLookup).toContain('.is("archived_at", null)');
    expect(save).toContain("content: message.content");
    expect(save).toContain('origin: "COPILOT"');
    expect(save).toContain("sourceMessageId: message.id");
    expect(save).not.toContain("campaign_creative_brief_sections");
    expect(save).not.toContain("approve_campaign_creative_direction_atomic");
    expect(save).not.toContain("develop_campaign_creative_direction_atomic");
    expect(save).not.toContain(".rpc(");
    expect(save).not.toMatch(/openai|brainstorm|evaluator/i);
  });

  it("reuses one source-backed row across Save and Develop", () => {
    const persistence = actions.slice(
      actions.indexOf("async function persistCreativeDirection"),
      actions.indexOf("async function getDirection"),
    );
    const bySource = actions.slice(
      actions.indexOf("async function getDirectionBySourceMessage"),
      actions.indexOf("async function getCopilotSourceMessage"),
    );
    const save = actionBody("saveCopilotDirectionAction");
    const develop = actionBody("developCopilotDirectionAction");
    expect(bySource).toContain('.eq("source_message_id", sourceMessageId)');
    expect(bySource).toContain('.eq("creative_brief_id", creativeBriefId)');
    expect(bySource).toContain('.eq("section_key", sectionKey)');
    expect(bySource).toContain('.eq("origin", "COPILOT")');
    expect(save).toContain("if (existingDirection)");
    expect(save).toContain("dedupeBySourceMessage: true");
    expect(persistence).toContain('onConflict: "source_message_id"');
    expect(persistence).toContain("ignoreDuplicates: true");
    expect(save).toContain("concurrentDirection");
    expect(save).not.toContain(".update(");
    expect(develop).toContain("if (existingDirection)");
    expect(develop).toContain(
      "return { ok: true as const, direction: existingDirection }",
    );
    expect(develop).toContain(
      "return { ok: true as const, direction: persisted }",
    );
    expect(develop).toContain("dedupeBySourceMessage: true");
    expect(develop).not.toContain("approve_campaign_creative_direction_atomic");
  });

  it("saves twice as one unapproved direction without changing approved content", async () => {
    const input = {
      campaignId,
      sectionKey: "BIG_IDEA" as const,
      assistantMessageId,
    };
    const first = await saveCopilotDirectionAction(input);
    const second = await saveCopilotDirectionAction(input);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) return;

    expect(second.direction.id).toBe(first.direction.id);
    expect(
      testState.directions.filter(
        (direction) => direction.source_message_id === assistantMessageId,
      ),
    ).toHaveLength(1);
    expect(first.direction).toMatchObject({
      origin: "COPILOT",
      approvedAt: null,
      approvedBy: null,
      sourceMessageId: assistantMessageId,
    });
    expect(second.direction.approvedAt).toBeNull();
    expect(
      testState.directions.find(
        (direction) => direction.source_message_id === assistantMessageId,
      )?.approved_at,
    ).toBeNull();
    expect(
      testState.directions.find(
        (direction) => direction.id === approvedDirectionId,
      )?.approved_at,
    ).toBe(timestamp);
    expect(testState.sectionContent).toBe("Existing human direction");
  });

  it("reuses the saved row when it is developed without changing approval", async () => {
    const input = {
      campaignId,
      sectionKey: "BIG_IDEA" as const,
      assistantMessageId,
    };
    const saved = await saveCopilotDirectionAction(input);
    const developed = await developCopilotDirectionAction(input);
    expect(saved.ok).toBe(true);
    expect(developed.ok).toBe(true);
    if (!saved.ok || !developed.ok) return;

    expect(developed.direction.id).toBe(saved.direction.id);
    expect(
      testState.directions.filter(
        (direction) => direction.source_message_id === assistantMessageId,
      ),
    ).toHaveLength(1);
    expect(developed.direction.approvedAt).toBeNull();
    expect(
      testState.directions.find(
        (direction) => direction.id === approvedDirectionId,
      )?.approved_at,
    ).toBe(timestamp);
    expect(
      testState.directions.filter((direction) => direction.approved_at),
    ).toHaveLength(1);
    expect(testState.sectionContent).toBe("Existing human direction");
  });

  it("returns the developed row when Save follows Develop", async () => {
    const input = {
      campaignId,
      sectionKey: "BIG_IDEA" as const,
      assistantMessageId,
    };
    const developed = await developCopilotDirectionAction(input);
    const saved = await saveCopilotDirectionAction(input);
    expect(developed.ok).toBe(true);
    expect(saved.ok).toBe(true);
    if (!developed.ok || !saved.ok) return;

    expect(saved.direction.id).toBe(developed.direction.id);
    expect(saved.direction.approvedAt).toBeNull();
    expect(
      testState.directions.filter(
        (direction) => direction.source_message_id === assistantMessageId,
      ),
    ).toHaveLength(1);
    expect(testState.sectionContent).toBe("Existing human direction");
  });

  it("atomically replaces the approved direction only after explicit approval", async () => {
    const saved = await saveCopilotDirectionAction({
      campaignId,
      sectionKey: "BIG_IDEA",
      assistantMessageId,
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;

    const approved = await approveCreativeDirectionAction({
      campaignId,
      sectionKey: "BIG_IDEA",
      directionId: saved.direction.id,
    });

    expect(approved.ok).toBe(true);
    if (!approved.ok) return;
    expect(approved.direction.approvedAt).toBe(timestamp);
    expect(approved.direction.approvedBy).toBe(profileId);
    expect(
      testState.directions.find(
        (direction) => direction.id === approvedDirectionId,
      )?.approved_at,
    ).toBeNull();
    expect(
      testState.directions.filter((direction) => direction.approved_at),
    ).toHaveLength(1);
    expect(testState.sectionContent).toBe(saved.direction.content);
  });

  it("marks an approved Direction ready without auto-finalizing the Strategy", async () => {
    const result = await approveCreativeDirectionAction({
      campaignId,
      sectionKey: "BIG_IDEA",
      directionId: approvedDirectionId,
    });

    expect(result.ok).toBe(true);
    expect(result).toMatchObject({
      readinessId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    });
    expect(actions).toContain('"mark_campaign_creative_direction_ready_atomic"');
    expect(workspace).toContain("prepareCreativeFoundationCandidateAction");
    expect(workspace).toContain("evaluateCreativeFoundationCandidateAction");
    expect(workspace).toContain("publishCreativeFoundationCandidateAction");
    expect(workspace).not.toContain("finalizeCreativeFoundationForVisualDevelopmentAction");
    expect(workspace).not.toContain('"visualDevelopmentReady" in result');
  });

  it("keeps the approved Direction retryable when readiness recording fails", async () => {
    testState.readinessError = true;

    const result = await approveCreativeDirectionAction({
      campaignId,
      sectionKey: "BIG_IDEA",
      directionId: approvedDirectionId,
    });

    expect(result).toMatchObject({
      ok: true,
      readinessError:
        "The Direction was approved, but its current provenance could not be confirmed.",
    });
    expect(result).not.toHaveProperty("readinessId");
  });

  it("blocks saving a Copilot proposal without sufficient Campaign evidence", async () => {
    testState.agentRun.evidence_status = "INSUFFICIENT";

    const result = await saveCopilotDirectionAction({
      campaignId,
      sectionKey: "BIG_IDEA",
      assistantMessageId,
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.message).toContain("شواهد کافی");
    expect(testState.directions).toHaveLength(1);
  });

  it("opens an exploratory Copilot proposal for alignment review without approving it", async () => {
    testState.agentRun.evidence_status = "INSUFFICIENT";
    testState.agentRun.evidence_refs = [];
    testState.message.sources = [];

    const result = await developCopilotDirectionAction({
      campaignId,
      sectionKey: "BIG_IDEA",
      assistantMessageId,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.direction).toMatchObject({
      sourceMessageId: assistantMessageId,
      approvedAt: null,
      approvedBy: null,
    });
    expect(testState.directions).toHaveLength(2);
    expect(
      testState.directions.find(
        (direction) => direction.id === approvedDirectionId,
      )?.approved_at,
    ).toBe(timestamp);
  });

  it("retries an alignment-review write against the legacy direction schema", async () => {
    testState.legacyDirectionSchema = true;

    const result = await developCopilotDirectionAction({
      campaignId,
      sectionKey: "BIG_IDEA",
      assistantMessageId,
    });

    expect(result.ok).toBe(true);
    expect(testState.directionWriteAttempts).toBe(2);
    const persisted = testState.directions.find(
      (direction) => direction.source_message_id === assistantMessageId,
    );
    expect(persisted).toMatchObject({
      development_state: "EXPLORED",
      is_selected: false,
    });
    expect(persisted?.approved_at).toBeUndefined();
    expect(testState.sectionContent).toBe("Existing human direction");
  });

  it("blocks alignment review when Copilot evidence provenance no longer matches", async () => {
    testState.message.sources = [];

    const result = await developCopilotDirectionAction({
      campaignId,
      sectionKey: "BIG_IDEA",
      assistantMessageId,
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.message).toContain("original Campaign Knowledge evidence");
    expect(testState.directions).toHaveLength(1);
  });

  it("blocks saving an orphaned historical Copilot message", async () => {
    testState.message.agent_run_id = null;

    const result = await saveCopilotDirectionAction({
      campaignId,
      sectionKey: "BIG_IDEA",
      assistantMessageId,
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.message).toContain("valid generation run");
    expect(testState.directions).toHaveLength(1);
  });

  it("reflects saved proposals immediately in Directions", () => {
    expect(workspace).toContain("saveCopilotDirectionAction");
    expect(workspace).toContain("activeProposalDirection");
    expect(workspace).toContain("storeLocalDirection(result.direction)");
    expect(workspace).toContain("Direction saved.");
    expect(workspace).toContain("CheckCircle2Icon");
    expect(workspace).toContain("Directions");
  });

  it("does not auto-approve or send a user-authored direction to OpenAI", () => {
    const start = actions.indexOf(
      "export async function addUserCreativeDirectionAction",
    );
    const end = actions.indexOf(
      "export async function updateCreativeDirectionAction",
    );
    const addUser = actions.slice(start, end);
    expect(addUser).toContain('origin: "USER"');
    expect(addUser).not.toContain("approve_campaign_creative_direction_atomic");
    expect(addUser).not.toMatch(/openai|brainstorm|evaluator/i);
  });

  it("checks the published Strategy narrowly when an existing Direction is edited", () => {
    const update = actionBody("updateCreativeDirectionAction");
    expect(update).toContain("hasReadyCreativeFoundationSnapshot");
    expect(update).not.toContain("getCreativeIdeationWorkspace");
  });

  it("persists evaluations against the exact approved or working direction", () => {
    expect(services).toContain("creative_direction_id");
    expect(agentActions).toContain(
      "foundationSnapshot?.directionIdsBySection.get(",
    );
    expect(agentActions).toContain("creativeDirectionId:");
  });

  it("shows persisted directions in one Directions library", () => {
    expect(workspace).not.toContain('type WorkspaceView = "CURRENT" | "SAVED"');
    expect(workspace).toContain("Directions");
    expect(workspace).not.toContain('id="selected-direction-tab"');
    expect(workspace).not.toContain('id="alternative-directions-tab"');
    expect(workspace).not.toContain("alternativeDirectionsLabel");
    expect(workspace).toContain("savedDirectionLibrary");
    expect(workspace).toContain("directionTitle(direction)");
    expect(workspace).toContain("directionExcerpt(direction)");
    expect(workspace).not.toContain("recentAlternatives");
    expect(workspace).not.toContain("Save the complete Creative Brief");
    expect(workspace).not.toContain("Save Creative Brief & create PDF");
  });

  it("adds USER directions without approval and approves only explicitly", () => {
    expect(workspace).toContain(
      "Write the Direction you want to compare against the Campaign Brain",
    );
    expect(workspace).toContain("Creative Direction saved.");
    expect(workspace).toContain("No Saved Directions yet.");
    expect(actions).toContain("export async function approveCreativeDirectionAction");
    expect(actions).toContain('"approve_campaign_creative_direction_atomic"');
    expect(actions).toContain('"select_campaign_creative_direction_atomic"');
    expect(actions).toContain("isApprovedDirectionRpcUnavailable");
  });
});
