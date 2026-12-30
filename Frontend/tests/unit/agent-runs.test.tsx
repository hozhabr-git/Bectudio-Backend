import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "test-token" }) }) }));
vi.mock("@/lib/backend/api", () => ({ ACCESS_COOKIE: "access", backendFetch: vi.fn() }));
vi.mock("@/features/agents/studio-queries", () => ({ getStudioVisibility: vi.fn(async () => ({})) }));
vi.mock("@/features/agents/skills/resolve", async (original) => ({
  ...await original<typeof import("@/features/agents/skills/resolve")>(),
  resolveRuntimeSkillPrompt: async () => "",
}));
import { backendFetch } from "@/lib/backend/api";
import { getStudioVisibility } from "@/features/agents/studio-queries";
import { readLlmModel } from "@/lib/llm/config";

vi.mock("@/features/agents/catalog/actions", () => ({
  activateAgentAction: vi.fn(),
  initialAgentActivationFormState: { status: "idle", message: "" },
}));

vi.mock("@/features/agents/runs/actions", () => ({
  runAgentAction: vi.fn(),
  initialAgentRunFormState: { status: "idle", message: "" },
  resolveAgentMediaUrlsAction: vi.fn(async () => []),
  deleteAgentGeneratedMediaAction: vi.fn(async () => ({ ok: true })),
  listAgentGeneratedMediaPageAction: vi.fn(async () => ({
    items: [],
    page: 1,
    pageSize: 6,
    totalCount: 0,
    hasPreviousPage: false,
    hasNextPage: false,
  })),
  setAgentGeneratedMediaPinAction: vi.fn(async () => ({ ok: true, pinned: true })),
  uploadGeneratedHistoryImageAction: vi.fn(async () => ({
    ok: true,
    path: "brand/run/0.jpg",
    runId: "run",
    createdAt: "2026-12-14T00:00:00.000Z",
  })),
  saveSkillChatIndexAction: vi.fn(async () => ({ ok: true })),
}));

vi.mock("@/features/agents/brain/queries", () => ({
  getBrandBrainWorkspace: vi.fn(),
}));

vi.mock("@/features/agents/runs/llm", () => ({
  createAgentRunResponse: vi.fn(),
  getAgentRunModel: vi.fn(() => "gpt-test"),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(),
}));

vi.mock("@/features/agents/runs/image-storage", () => ({
  agentImagesBucket: "agent-images",
  agentImageSignedUrlTtlSeconds: 1800,
  uploadAgentImagePng: vi.fn(),
  uploadAgentVideoMp4: vi.fn(),
  uploadAgentBinary: vi.fn(),
  uploadAgentDocumentHtml: vi.fn(),
  agentDocumentStoragePath: (brandId: string, runId: string) =>
    `${brandId}/${runId}/document.html`,
  createAgentImageSignedUrl: vi.fn(),
  createAgentImageSignedUrls: vi.fn(),
  deleteAgentMedia: vi.fn(),
}));

vi.mock("@/features/openrouter/usage", () => ({
  withRunUsageReservation: vi.fn(
    async ({
      brandId,
      kind,
      operation,
    }: {
      brandId: string;
      kind: "TEXT" | "IMAGE" | "EMBEDDING";
      operation: (reservation: {
        id: string;
        brandId: string;
        kind: "TEXT" | "IMAGE" | "EMBEDDING";
      }) => Promise<unknown>;
    }) => operation({ id: `reservation-${kind}`, brandId, kind }),
  ),
  recordRunUsage: vi.fn(() => Promise.resolve("usage-1")),
  attachRunUsage: vi.fn(() => Promise.resolve()),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: vi.fn(),
  }),
}));

import { getBrandBrainWorkspace } from "@/features/agents/brain/queries";
import { AgentDetail } from "@/features/agents/catalog/components/AgentDetail";
import type {
  AgentCatalogAccess,
  AgentCatalogItem,
} from "@/features/agents/catalog/types";
import {
  createAgentRunResponse,
  getAgentRunModel,
} from "@/features/agents/runs/llm";
import { getAgentSystemPrompt } from "@/features/agents/runs/prompts";
import {
  agentRunProvider,
  buildAgentKnowledgeModuleScope,
  extractAgentRunSources,
  parseRequiredModuleTypes,
  toAgentRunAuditMetadata,
  parseExcludedRunIds,
  validateAgentRunFormData,
} from "@/features/agents/runs/schema";
import {
  deleteAgentGeneratedMediaAction,
  listAgentGeneratedMediaPageAction,
  resolveAgentMediaUrlsAction,
  runAgentAction,
  setAgentGeneratedMediaPinAction,
} from "@/features/agents/runs/actions";
import { deleteAgentMedia } from "@/features/agents/runs/image-storage";
import {
  isAgentRunServiceError,
  deleteCatalogAgentMedia,
  runCatalogAgent,
} from "@/features/agents/runs/services";
import type { AgentRunHistoryItem } from "@/features/agents/runs/types";
import type { UserProfile } from "@/features/auth/types";
import { createAdminClient } from "@/lib/supabase/admin";
import { formData } from "@/tests/helpers/formData";

const mockedGetBrandBrainWorkspace = vi.mocked(getBrandBrainWorkspace);
const mockedCreateAgentRunResponse = vi.mocked(createAgentRunResponse);
const mockedGetAgentRunModel = vi.mocked(getAgentRunModel);
const mockedCreateAdminClient = vi.mocked(createAdminClient);
const mockedDeleteAgentMedia = vi.mocked(deleteAgentMedia);
const mockedResolveAgentMediaUrlsAction = vi.mocked(resolveAgentMediaUrlsAction);
const mockedDeleteAgentGeneratedMediaAction = vi.mocked(
  deleteAgentGeneratedMediaAction,
);
const mockedListAgentGeneratedMediaPageAction = vi.mocked(
  listAgentGeneratedMediaPageAction,
);
const mockedSetAgentGeneratedMediaPinAction = vi.mocked(
  setAgentGeneratedMediaPinAction,
);
const mockedRunAgentAction = vi.mocked(runAgentAction);

function profile(): UserProfile {
  return {
    id: "profile-1",
    auth_user_id: "auth-1",
    email: "owner@example.com",
    full_name: null,
    global_role: "REGISTERED_USER",
  };
}

function brainWorkspace(overrides: Record<string, unknown> = {}) {
  return {
    access: {
      brandId: "brand-1",
      brandName: "Helio",
      membershipRole: "OWNER",
      planName: "ADVANCED",
    },
    agent: {
      id: "brain-agent-1",
      key: "BRAND_INTEGRATOR_BRAIN",
      name: "BRAND_INTEGRATOR_BRAIN",
    },
    readiness: {
      isReady: true,
      status: "READY",
      message: "Brand Brain is ready.",
      knowledgeBaseId: "kb-1",
      providerVectorStoreId: "vs_current_brand",
      syncedFileCount: 1,
    },
    ...overrides,
  };
}

function access(): AgentCatalogAccess {
  return {
    brandId: "brand-1",
    brandName: "Helio",
    membershipRole: "OWNER",
    planName: "ADVANCED",
  };
}

function activeAgent(overrides: Partial<AgentCatalogItem> = {}): AgentCatalogItem {
  return {
    key: "STORY_TELLER",
    slug: "story-teller",
    name: "Story Teller",
    description: "Narrative development support.",
    agentId: "agent-1",
    entitlementId: "entitlement-1",
    entitlementStatus: "ACTIVE",
    displayState: "ACTIVE",
    isActivatable: false,
    stateMessage: "Story Teller is active.",
    activatedAt: "2026-05-18T08:00:00.000Z",
    ...overrides,
  };
}

function runHistory(): AgentRunHistoryItem[] {
  return [
    {
      id: "run-1",
      agentId: "agent-1",
      brandId: "brand-1",
      userId: "profile-1",
      createdAt: "2026-05-18T08:30:00.000Z",
      promptExcerpt: "Build a narrative arc for launch.",
      answerExcerpt: "Lead with the market shift and the brand's role.",
      model: "gpt-test",
      sources: [{ fileName: "brand-knowledge.pdf", score: 0.91 }],
      imagePaths: [],
      videoPaths: [],
    },
  ];
}

function queryBuilder(result: unknown) {
  const builder = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    in: vi.fn(() => builder),
    not: vi.fn(() => builder),
    maybeSingle: vi.fn(() => Promise.resolve(result)),
    single: vi.fn(() => Promise.resolve(result)),
  };

  return builder;
}

function listBuilder(result: unknown) {
  const builder = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    not: vi.fn(() => builder),
    in: vi.fn(() => Promise.resolve(result)),
  };

  return builder;
}

function setupRunClient({
  agentRequiredModules = [],
  entitlementStatus = "ACTIVE",
  userAgentOverrideEnabled = null,
  modules = [],
  knowledgeFiles = [],
}: {
  agentRequiredModules?: unknown;
  entitlementStatus?: string | null;
  userAgentOverrideEnabled?: boolean | null;
  modules?: Array<{ id: string }>;
  knowledgeFiles?: Array<{ module_id: string | null }>;
} = {}) {
  vi.mocked(getStudioVisibility).mockResolvedValue({ STORY_TELLER: true, IMAGE_GENERATOR: true, VIDEO_GENERATOR: true });
  vi.mocked(backendFetch).mockImplementation(async path => {
    const data = path === "catalog/agents" ? [{ id: "backend-agent-1", key: "STORY_TELLER" }]
      : path.endsWith("my-agent-overrides") ? (userAgentOverrideEnabled == null ? [] : [{ agentId: "backend-agent-1", isEnabled: userAgentOverrideEnabled }])
      : path.endsWith("my-agents") ? { unrestricted: true, agentKeys: [] }
      : path.endsWith("agent-entitlements") ? (entitlementStatus ? [{ agentId: "backend-agent-1", status: entitlementStatus }] : [])
      : [];
    return { ok: true, status: 200, message: "", data } as never;
  });
  const agentBuilder = queryBuilder({
    data: {
      id: "agent-1",
      key: "STORY_TELLER",
      name: "Story Teller",
      required_modules: agentRequiredModules,
    },
    error: null,
  });
  const entitlementBuilder = queryBuilder({
    data: entitlementStatus
      ? { id: "entitlement-1", status: entitlementStatus }
      : null,
    error: null,
  });
  const userAgentOverrideBuilder = queryBuilder({
    data: { is_enabled: userAgentOverrideEnabled },
    error: null,
  });
  const modulesBuilder = listBuilder({ data: modules, error: null });
  const knowledgeBuilder = listBuilder({ data: knowledgeFiles, error: null });
  const agentRunsResult = Promise.resolve({ data: [] as unknown[], error: null });
  const agentRunsBuilder = {
    insert: vi.fn(() => agentRunsBuilder),
    update: vi.fn(() => agentRunsBuilder),
    select: vi.fn(() => agentRunsBuilder),
    eq: vi.fn(() => agentRunsBuilder),
    filter: vi.fn(() => agentRunsBuilder),
    gte: vi.fn(() => agentRunsBuilder),
    order: vi.fn(() => agentRunsBuilder),
    limit: vi.fn(() => agentRunsBuilder),
    single: vi.fn(() =>
      Promise.resolve({ data: { id: "run-1" }, error: null }),
    ),
    then: (
      resolve: (value: unknown) => unknown,
      reject?: (reason: unknown) => unknown,
    ) => agentRunsResult.then(resolve, reject),
  };
  const auditBuilder = {
    insert: vi.fn((value: unknown) =>
      Promise.resolve({ data: value, error: null }),
    ),
  };
  const brandsBuilder = queryBuilder({
    data: {
      monthly_budget_cents: null,
      default_text_model: null,
      default_image_model: null,
    },
    error: null,
  });
  const usageQueryBuilder = {
    select: vi.fn(() => usageQueryBuilder),
    eq: vi.fn(() => usageQueryBuilder),
    gte: vi.fn(() => Promise.resolve({ data: [], error: null })),
    insert: vi.fn((value: unknown) =>
      Promise.resolve({ data: value, error: null }),
    ),
  };
  const from = vi.fn((table: string) => {
    if (table === "agents") return agentBuilder;
    if (table === "agent_entitlements") return entitlementBuilder;
    if (table === "user_agent_overrides") return userAgentOverrideBuilder;
    if (table === "brand_modules") return modulesBuilder;
    if (table === "knowledge_files") return knowledgeBuilder;
    if (table === "agent_runs") return agentRunsBuilder;
    if (table === "audit_logs") return auditBuilder;
    if (table === "brands") return brandsBuilder;
    if (table === "agent_run_usage") return usageQueryBuilder;
    throw new Error(`Unexpected table ${table}`);
  });

  mockedCreateAdminClient.mockReturnValue({ from } as never);

  return {
    agentBuilder,
    entitlementBuilder,
    userAgentOverrideBuilder,
    modulesBuilder,
    knowledgeBuilder,
    agentRunsBuilder,
    auditBuilder,
    brandsBuilder,
    usageQueryBuilder,
  };
}

describe("agent run rules", () => {
  it("follows each skill line by line without a platform scenario", () => {
    const keys = [
      "STORY_TELLER",
      "IMAGE_GENERATOR",
      "VIDEO_GENERATOR",
      "CAMPAIGN_MAKER",
      "BRAND_DIGITAL_ACTIVATION",
      "AVATAR",
      "DETAIL_DESIGN",
      "SECURE_CHAT",
      "BEXLOGIX",
    ] as const;

    for (const agentKey of keys) {
      const prompt = getAgentSystemPrompt(agentKey);
      expect(prompt).toContain("Follow this skill line by line");
      expect(prompt).not.toContain("Iranian consumer behavior");
      expect(prompt).not.toContain("originally written in Persian, not translated");
      expect(prompt).not.toContain("current brand knowledge base");
    }

    expect(getAgentSystemPrompt("IMAGE_GENERATOR")).toContain(
      "graphic-designer service",
    );
    expect(getAgentSystemPrompt("IMAGE_GENERATOR")).toContain("QUESTION:");
    expect(getAgentSystemPrompt("IMAGE_GENERATOR")).toContain(
      "Do not skip skill questions about the user's request",
    );
    expect(getAgentSystemPrompt("IMAGE_GENERATOR")).toContain(
      "embed Brand Brain visual facts from the feed",
    );
    expect(getAgentSystemPrompt("VIDEO_GENERATOR")).toContain("QUESTION:");
    expect(getAgentSystemPrompt("STORY_TELLER")).not.toContain("PROMPT:");
    expect(getAgentSystemPrompt("STORY_TELLER")).not.toContain(
      "Brand Brain colors",
    );
  });

  it("validates agent run form input", () => {
    const parseAgentKey = vi.fn((value: string) =>
      value === "story-teller" ? "STORY_TELLER" : null,
    );

    expect(
      validateAgentRunFormData(
        formData({
          agent_key: " story-teller ",
          prompt: "  Build the campaign frame.  ",
        }),
        parseAgentKey,
      ),
    ).toEqual({
      agentKey: "STORY_TELLER",
      prompt: "Build the campaign frame.",
      error: null,
    });
    expect(validateAgentRunFormData(new FormData(), parseAgentKey).error).toBe(
      "Choose a valid agent.",
    );
  });

  it("keeps a new chat sheet from reading runs that belong to earlier sheets", () => {
    expect(
      parseExcludedRunIds(
        JSON.stringify([
          "af0a26ff-dcb8-4cec-b180-c6a5ff3ea595",
          "  ",
          12,
        ]),
      ),
    ).toEqual(["af0a26ff-dcb8-4cec-b180-c6a5ff3ea595"]);
    expect(parseExcludedRunIds("not-json")).toEqual([]);
  });

  it("builds module filters from required modules and synced module ids", () => {
    expect(
      parseRequiredModuleTypes([
        "Brand Knowledge",
        "Brand Knowledge",
        "  Visual System  ",
        "",
      ]),
    ).toEqual(["Brand Knowledge", "Visual System"]);

    expect(
      buildAgentKnowledgeModuleScope({
        requiredModuleTypes: [],
        syncedModuleIds: ["module-1"],
      }),
    ).toEqual({
      requiredModuleTypes: [],
      filteredModuleIds: [],
      filter: null,
    });

    expect(
      buildAgentKnowledgeModuleScope({
        requiredModuleTypes: ["Brand Knowledge"],
        syncedModuleIds: ["module-1"],
      }).filter,
    ).toEqual({ key: "module_id", type: "eq", value: "module-1" });

    expect(
      buildAgentKnowledgeModuleScope({
        requiredModuleTypes: ["Brand Knowledge"],
        syncedModuleIds: ["module-1", "module-2"],
      }).filter,
    ).toEqual({
      key: "module_id",
      type: "in",
      value: ["module-1", "module-2"],
    });
  });

  it("extracts safe file-search source metadata without document content", () => {
    const sources = extractAgentRunSources({
      output: [
        {
          type: "file_search_call",
          results: [
            {
              file_id: "file_openai_1",
              filename: "brand-system.pdf",
              score: 0.94,
              attributes: {
                module_id: "module-1",
                nested: { ignored: true },
              },
              text: "do not persist retrieved document text",
            },
          ],
        },
      ],
    });
    const sourcesJson = JSON.stringify(sources);

    expect(sources).toEqual([
      {
        fileName: "brand-system.pdf",
        providerFileId: "file_openai_1",
        score: 0.94,
        attributes: { module_id: "module-1" },
      },
    ]);
    expect(sourcesJson).not.toContain("retrieved document text");
  });

  it("builds safe audit metadata without prompt or answer content", () => {
    const audit = toAgentRunAuditMetadata({
      brandId: "brand-1",
      agentId: "agent-1",
      agentKey: "STORY_TELLER",
      runId: "run-1",
      userId: "profile-1",
      model: "gpt-test",
    });
    const auditJson = JSON.stringify(audit);

    expect(audit).toEqual({
      brand_id: "brand-1",
      agent_id: "agent-1",
      agent_key: "STORY_TELLER",
      run_id: "run-1",
      user_id: "profile-1",
      model: "gpt-test",
    });
    expect(auditJson).not.toContain("prompt");
    expect(auditJson).not.toContain("answer");
  });
});

describe("agent run service", () => {
  afterEach(() => vi.unstubAllEnvs());
  beforeEach(() => {
    vi.stubEnv("OPENROUTER_MODEL", "anthropic/claude-sonnet-5.5");
    vi.stubEnv("AI_MODEL_VIDEO", "seedance_2_5");
    vi.clearAllMocks();
    mockedGetBrandBrainWorkspace.mockResolvedValue(brainWorkspace() as never);
    mockedGetAgentRunModel.mockReturnValue("gpt-test");
    mockedCreateAgentRunResponse.mockResolvedValue({
      responseId: "resp-1",
      answer: "A disciplined strategic response.",
      retrievedSources: [
        {
          fileName: "brand-knowledge.pdf",
          providerFileId: "knowledge-1",
          score: 0.91,
          attributes: { chunk_id: "chunk-1", knowledge_file_id: "knowledge-1" },
        },
      ],
      displaySources: [{ fileName: "brand-knowledge.pdf", score: 0.91 }],
      outputLanguage: {
        languageCode: "en",
        locale: "en-US",
        textDirection: "ltr",
        source: "PLATFORM_DEFAULT",
        confidence: 0.5,
      },
      usage: {
        promptTokens: 10,
        completionTokens: 20,
        costCents: 0.15,
        model: readLlmModel(),
      },
    });
  });

  it("allows missing admin overrides and persists runs under the current brand", async () => {
    const builders = setupRunClient();

    const result = await runCatalogAgent({
      profile: profile(),
      agentKey: "STORY_TELLER",
      prompt: "Build the narrative frame.",
    });

    expect(result).toMatchObject({
      runId: "run-1",
      answer: "A disciplined strategic response.",
      model: readLlmModel(),
    });
    expect(mockedCreateAgentRunResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        agentKey: "STORY_TELLER",
        brandId: "brand-1",
        moduleScope: expect.objectContaining({ filter: null }),
      }),
    );
    expect(builders.agentRunsBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        brand_id: "brand-1",
        agent_id: "agent-1",
        user_id: "profile-1",
        input: expect.objectContaining({
          prompt: "Build the narrative frame.",
          agent_key: "STORY_TELLER",
          required_modules: [],
          filtered_module_ids: [],
        }),
        output: expect.objectContaining({
          answer: "A disciplined strategic response.",
          response_id: "resp-1",
        }),
        provider: agentRunProvider,
        model: readLlmModel(),
        cost: null,
      }),
    );

    const auditCall = builders.auditBuilder.insert.mock.calls[0]?.[0];
    const auditJson = JSON.stringify(auditCall);

    expect(auditCall).toMatchObject({
      action: "agent_run_created",
      entity_type: "agent_run",
      entity_id: "run-1",
      brand_id: "brand-1",
    });
    expect(auditJson).not.toContain("Build the narrative frame");
    expect(auditJson).not.toContain("disciplined strategic response");
  });

  it("builds a module_id File Search filter from agents.required_modules", async () => {
    setupRunClient({
      agentRequiredModules: ["Brand Knowledge", "Visual System"],
      modules: [{ id: "module-1" }, { id: "module-2" }],
      knowledgeFiles: [{ module_id: "module-1" }, { module_id: "module-2" }],
    });

    await runCatalogAgent({
      profile: profile(),
      agentKey: "STORY_TELLER",
      prompt: "Translate the knowledge into a storyline.",
    });

    expect(mockedCreateAgentRunResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        moduleScope: expect.objectContaining({
          requiredModuleTypes: ["Brand Knowledge", "Visual System"],
          filteredModuleIds: ["module-1", "module-2"],
          filter: {
            key: "module_id",
            type: "in",
            value: ["module-1", "module-2"],
          },
        }),
      }),
    );
  });

  it("rejects Specialist, locked Brain, and user-disabled agent access", async () => {
    mockedGetBrandBrainWorkspace.mockResolvedValue(
      brainWorkspace({
        access: {
          brandId: "brand-1",
          brandName: "Helio",
          membershipRole: "BRAND_SPECIALIST",
          planName: "ADVANCED",
        },
      }) as never,
    );
    setupRunClient();

    await expect(
      runCatalogAgent({
        profile: profile(),
        agentKey: "STORY_TELLER",
        prompt: "Run this.",
      }),
    ).rejects.toSatisfy(isAgentRunServiceError);

    mockedGetBrandBrainWorkspace.mockResolvedValue(
      brainWorkspace({
        readiness: {
          isReady: false,
          status: "KNOWLEDGE_BASE_NOT_SYNCED",
          message: "Brand Brain is locked.",
          knowledgeBaseId: "kb-1",
          providerVectorStoreId: null,
          syncedFileCount: 0,
        },
      }) as never,
    );

    await expect(
      runCatalogAgent({
        profile: profile(),
        agentKey: "STORY_TELLER",
        prompt: "Run this.",
      }),
    ).rejects.toSatisfy(isAgentRunServiceError);

    mockedGetBrandBrainWorkspace.mockResolvedValue(brainWorkspace() as never);
    setupRunClient({ userAgentOverrideEnabled: false });

    await expect(
      runCatalogAgent({
        profile: profile(),
        agentKey: "STORY_TELLER",
        prompt: "Run this.",
      }),
    ).rejects.toSatisfy(isAgentRunServiceError);
  });

  it("rejects an unselected studio before running the model", async () => {
    setupRunClient();
    vi.mocked(getStudioVisibility).mockResolvedValue({});
    await expect(runCatalogAgent({ profile: profile(), agentKey: "STORY_TELLER", prompt: "Run this." })).rejects.toThrow("hidden");
    expect(mockedCreateAgentRunResponse).not.toHaveBeenCalled();
  });

  it("rejects hidden studios and suspended entitlements before running the model", async () => {
    setupRunClient();
    vi.mocked(getStudioVisibility).mockResolvedValue({ STORY_TELLER: false });
    await expect(runCatalogAgent({ profile: profile(), agentKey: "STORY_TELLER", prompt: "Run this." })).rejects.toThrow("hidden");
    setupRunClient({ entitlementStatus: "SUSPENDED" });
    await expect(runCatalogAgent({ profile: profile(), agentKey: "STORY_TELLER", prompt: "Run this." })).rejects.toThrow("suspended");
    expect(mockedCreateAgentRunResponse).not.toHaveBeenCalled();
  });

  it("lets mapped skills use the shared canvas when legacy module files are absent", async () => {
    setupRunClient({
      agentRequiredModules: ["Brand Knowledge"],
      modules: [{ id: "module-1" }],
      knowledgeFiles: [],
    });

    await runCatalogAgent({ profile: profile(), agentKey: "STORY_TELLER", prompt: "Run this." });
    expect(mockedCreateAgentRunResponse).toHaveBeenCalledWith(expect.objectContaining({
      moduleScope: expect.objectContaining({ filteredModuleIds: [] }),
    }));
  });
});

describe("deleteCatalogAgentMedia", () => {
  const brandId = "11111111-1111-1111-1111-111111111111";
  const runId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
  const imagePath = `${brandId}/${runId}/0.png`;
  const videoPath = `${brandId}/${runId}/0.mp4`;

  function setupDeleteClient(data: { id: string; output: unknown } | null) {
    const builder: {
      select: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
      eq: ReturnType<typeof vi.fn>;
      maybeSingle: ReturnType<typeof vi.fn>;
      then: (resolve: (value: { error: null }) => unknown) => unknown;
    } = {
      select: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn(),
      then: (resolve) => resolve({ error: null }),
    };
    builder.select.mockReturnValue(builder);
    builder.update.mockReturnValue(builder);
    builder.delete.mockReturnValue(builder);
    builder.eq.mockReturnValue(builder);
    builder.maybeSingle.mockResolvedValue({ data, error: null });
    mockedCreateAdminClient.mockReturnValue({
      from: vi.fn(() => builder),
    } as never);
    return builder;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mockedDeleteAgentMedia.mockResolvedValue(undefined);
  });

  it("removes an owned image from storage and run output", async () => {
    const builder = setupDeleteClient({
      id: runId,
      output: { image_paths: [imagePath], video_paths: [videoPath] },
    });

    await deleteCatalogAgentMedia({ brandId, storagePath: imagePath });

    expect(mockedDeleteAgentMedia).toHaveBeenCalledWith(imagePath);
    expect(builder.update).toHaveBeenCalledWith({
      output: {
        image_paths: [],
        video_paths: [videoPath],
      },
    });
  });

  it("removes an owned video from storage and run output", async () => {
    const builder = setupDeleteClient({
      id: runId,
      output: { image_paths: [], video_paths: [videoPath] },
    });

    await deleteCatalogAgentMedia({ brandId, storagePath: videoPath });

    expect(mockedDeleteAgentMedia).toHaveBeenCalledWith(videoPath);
    expect(builder.update).toHaveBeenCalledWith({
      output: {
        image_paths: [],
        video_paths: [],
      },
    });
  });

  it("rejects a path from another brand", async () => {
    await expect(
      deleteCatalogAgentMedia({
        brandId,
        storagePath:
          "22222222-2222-2222-2222-222222222222/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb/0.png",
      }),
    ).rejects.toSatisfy(isAgentRunServiceError);
    expect(mockedDeleteAgentMedia).not.toHaveBeenCalled();
  });

  it("rejects a path that is not on the run", async () => {
    setupDeleteClient({
      id: runId,
      output: { image_paths: [imagePath], video_paths: [] },
    });

    await expect(
      deleteCatalogAgentMedia({ brandId, storagePath: videoPath }),
    ).rejects.toSatisfy(isAgentRunServiceError);
    expect(mockedDeleteAgentMedia).not.toHaveBeenCalled();
  });
});

describe("agent run components", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("renders the chat workspace with scoped run history for active agents", () => {
    render(
      <AgentDetail
        access={access()}
        agent={activeAgent()}
        runHistory={runHistory()}
      />,
    );

    // Composer (icon-only send button) and prompt textarea
    expect(screen.getByRole("button", { name: "Send" })).toBeVisible();
    expect(screen.getByRole("textbox")).toBeVisible();
    // History bubbles, and the same title in the left chat list
    expect(screen.getByRole("navigation", { name: "Chats" })).toBeVisible();
    expect(screen.getAllByText("Build a narrative arc for launch.")).toHaveLength(2);
    expect(
      screen.getByText("Lead with the market shift and the brand's role."),
    ).toBeVisible();
    expect(screen.queryByText(/brand-knowledge\.pdf/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Activate agent" }),
    ).not.toBeInTheDocument();
  });

  it("shows older conversations above the newest one", () => {
    render(
      <AgentDetail
        access={access()}
        agent={activeAgent()}
        runHistory={[
          {
            ...runHistory()[0],
            id: "run-new",
            createdAt: "2026-05-18T10:00:00.000Z",
            promptExcerpt: "Newest prompt.",
            answerExcerpt: "Newest answer.",
          },
          {
            ...runHistory()[0],
            id: "run-old",
            createdAt: "2026-05-18T08:00:00.000Z",
            promptExcerpt: "Oldest prompt.",
            answerExcerpt: "Oldest answer.",
          },
        ]}
      />,
    );

    const oldest = screen
      .getAllByText("Oldest prompt.")
      .find((node) => node.tagName === "P");
    const newest = screen
      .getAllByText("Newest prompt.")
      .find((node) => node.tagName === "P");
    expect(oldest).toBeTruthy();
    expect(newest).toBeTruthy();
    expect(
      oldest!.compareDocumentPosition(newest!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("keeps a slow first question above replies that were saved sooner", () => {
    render(
      <AgentDetail
        access={access()}
        agent={activeAgent()}
        runHistory={[
          {
            ...runHistory()[0],
            id: "run-later",
            createdAt: "2026-05-18T10:00:04.000Z",
            startedAt: "2026-05-18T10:00:03.000Z",
            promptExcerpt: "اضافه کردن فروش",
            answerExcerpt: "کدام روش؟",
          },
          {
            ...runHistory()[0],
            id: "run-first",
            createdAt: "2026-05-18T10:00:20.000Z",
            startedAt: "2026-05-18T10:00:00.000Z",
            promptExcerpt: "یه تقویم بهم بده",
            answerExcerpt: "برای کدام محصول؟",
          },
        ]}
      />,
    );

    const first = screen
      .getAllByText("یه تقویم بهم بده")
      .find((node) => node.tagName === "P");
    const later = screen
      .getAllByText("اضافه کردن فروش")
      .find((node) => node.tagName === "P");
    expect(first).toBeTruthy();
    expect(later).toBeTruthy();
    expect(
      first!.compareDocumentPosition(later!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("opens a blank chat sheet when New Chat is clicked", async () => {
    const user = userEvent.setup();
    const brandId = "11111111-1111-1111-1111-111111111111";
    const runId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
    const imagePath = `${brandId}/${runId}/0.png`;
    mockedResolveAgentMediaUrlsAction.mockImplementation(async (paths) =>
      paths.map((path) => `https://signed.test/${path}`),
    );

    render(
      <AgentDetail
        access={access()}
        agent={activeAgent({
          key: "IMAGE_GENERATOR",
          slug: "graphic-designer",
          name: "Graphic Designer",
        })}
        runHistory={[
          {
            ...runHistory()[0],
            promptExcerpt: "Make a product still.",
            answerExcerpt: "A cinematic product still.",
            imagePaths: [imagePath],
            videoPaths: [],
          },
        ]}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Generated History" }),
    ).toBeVisible();
    expect(screen.getAllByText("Make a product still.")).toHaveLength(2);
    expect(screen.getByText("A cinematic product still.")).toBeVisible();
    await waitFor(() => {
      expect(
        screen.getAllByRole("button", { name: "Delete image" }).length,
      ).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole("button", { name: "New Chat" }));

    expect(screen.getAllByText("Make a product still.")).toHaveLength(1);
    expect(
      screen.queryByText("A cinematic product still."),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("خوش آمدید! 👋"),
    ).toBeVisible();
    expect(
      screen.getAllByRole("button", { name: "Delete image" }).length,
    ).toBeGreaterThan(0);
    expect(
      screen.queryByText("No generated image/video yet."),
    ).not.toBeInTheDocument();
  });

  it("keeps the new chat empty after remounting as if the page was refreshed", async () => {
    const user = userEvent.setup();
    const brandId = "11111111-1111-1111-1111-111111111111";
    const runId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
    const imagePath = `${brandId}/${runId}/0.png`;
    mockedResolveAgentMediaUrlsAction.mockImplementation(async (paths) =>
      paths.map((path) => `https://signed.test/${path}`),
    );
    const history = [
      {
        ...runHistory()[0],
        promptExcerpt: "Make a product still.",
        answerExcerpt: "A cinematic product still.",
        imagePaths: [imagePath],
        videoPaths: [],
      },
    ];
    const ui = (
      <AgentDetail
        access={access()}
        agent={activeAgent({
          key: "IMAGE_GENERATOR",
          slug: "graphic-designer",
          name: "Graphic Designer",
        })}
        runHistory={history}
      />
    );

    const { unmount } = render(ui);
    await user.click(screen.getByRole("button", { name: "New Chat" }));
    expect(screen.getAllByText("Make a product still.")).toHaveLength(1);
    expect(screen.queryByText("A cinematic product still.")).not.toBeInTheDocument();
    unmount();

    render(ui);
    await waitFor(() => {
      expect(screen.getAllByText("Make a product still.")).toHaveLength(1);
    });
    expect(screen.queryByText("A cinematic product still.")).not.toBeInTheDocument();
    expect(
      screen.getByText("خوش آمدید! 👋"),
    ).toBeVisible();
    await waitFor(() => {
      expect(
        screen.getAllByRole("button", { name: "Delete image" }).length,
      ).toBeGreaterThan(0);
    });
  });

  it("reopens, pins, and deletes a skill chat from the left list", async () => {
    const user = userEvent.setup();
    render(
      <AgentDetail
        access={access()}
        agent={activeAgent({
          key: "IMAGE_GENERATOR",
          slug: "graphic-designer",
          name: "Graphic Designer",
        })}
        runHistory={[
          {
            ...runHistory()[0],
            promptExcerpt: "Make a product still.",
            answerExcerpt: "A cinematic product still.",
          },
        ]}
      />,
    );

    await user.click(screen.getByRole("button", { name: "New Chat" }));
    expect(screen.queryByText("A cinematic product still.")).not.toBeInTheDocument();
    const chatTitles = () =>
      within(screen.getByRole("navigation", { name: "Chats" })).getAllByRole("button", {
        name: /Make a product still\.|New chat/,
      });
    expect(chatTitles()[0]).toHaveTextContent("New chat");

    await user.click(screen.getByRole("button", { name: "Make a product still." }));
    expect(screen.getByText("A cinematic product still.")).toBeVisible();

    const savedChat = screen.getByRole("button", { name: "Make a product still." })
      .parentElement as HTMLElement;
    await user.click(within(savedChat).getByRole("button", { name: "Pin chat" }));
    expect(chatTitles()[0]).toHaveTextContent("New chat");
    expect(chatTitles()[1]).toHaveTextContent("Make a product still.");

    await user.click(within(savedChat).getByRole("button", { name: "Delete chat" }));
    expect(screen.queryByText("Make a product still.")).not.toBeInTheDocument();
    expect(screen.queryByText("A cinematic product still.")).not.toBeInTheDocument();
  });

  it("shows video model and quality dropdowns on Director", () => {
    render(
      <AgentDetail
        access={access()}
        agent={activeAgent({
          key: "VIDEO_GENERATOR",
          slug: "director",
          name: "Director",
          description: "On-brand film direction and generation from Brand Brain.",
        })}
      />,
    );

    expect(screen.getByLabelText("Video model")).toBeVisible();
    expect(screen.getByLabelText("Quality")).toBeVisible();
    expect(screen.getByText("Seedance 2.5")).toBeInTheDocument();
    expect(screen.getByText("Seedance 2")).toBeInTheDocument();
    expect(screen.getByText("480")).toBeInTheDocument();
    expect(screen.getByText("720")).toBeInTheDocument();
    expect(screen.getByText("1080")).toBeInTheDocument();
  });

  it("shows trash buttons on generated images and videos", async () => {
    const brandId = "11111111-1111-1111-1111-111111111111";
    const runId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
    const imagePath = `${brandId}/${runId}/0.png`;
    const videoPath = `${brandId}/${runId}/0.mp4`;
    mockedResolveAgentMediaUrlsAction.mockImplementation(async (paths) =>
      paths.map((path) => `https://signed.test/${path}`),
    );

    render(
      <AgentDetail
        access={access()}
        agent={activeAgent({
          key: "VIDEO_GENERATOR",
          slug: "director",
          name: "Director",
        })}
        runHistory={[
          {
            ...runHistory()[0],
            imagePaths: [imagePath],
            videoPaths: [videoPath],
          },
        ]}
      />,
    );

    await waitFor(() => {
      expect(
        screen.getAllByRole("button", { name: "Delete image" }).length,
      ).toBeGreaterThan(0);
      expect(
        screen.getAllByRole("button", { name: "Delete video" }).length,
      ).toBeGreaterThan(0);
    });
    const historyVideo = screen
      .getAllByRole("button", { name: "Preview video" })
      .find((button) => button.className.includes("flex-col"));
    expect(historyVideo?.querySelector("video")).toBeNull();
    expect(historyVideo?.querySelector("img")?.getAttribute("src")).toBe(
      `https://signed.test/${brandId}/${runId}/0.video.thumb.jpg`,
    );
    expect(mockedDeleteAgentGeneratedMediaAction).not.toHaveBeenCalled();
  });

  it("shows generated history placeholders until thumbnails are ready", async () => {
    const brandId = "11111111-1111-1111-1111-111111111111";
    const runId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
    const imagePath = `${brandId}/${runId}/0.png`;
    let finish: () => void = () => { throw new Error("Media resolver not initialized"); };
    mockedResolveAgentMediaUrlsAction.mockImplementation(
      (paths) =>
        new Promise((resolve) => {
          finish = () =>
            resolve(paths.map((path) => `https://signed.test/${path}`));
        }),
    );

    render(
      <AgentDetail
        access={access()}
        agent={activeAgent({
          key: "IMAGE_GENERATOR",
          slug: "graphic-designer",
          name: "Graphic Designer",
        })}
        runHistory={[
          {
            ...runHistory()[0],
            imagePaths: [imagePath],
            videoPaths: [],
          },
        ]}
      />,
    );

    await waitFor(() => {
      expect(
        screen.getByRole("status", { name: "Loading generated history" }),
      ).toBeVisible();
    });
    expect(screen.getByRole("button", { name: "Upload image" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Preview image" })).toBeNull();

    if (typeof finish === "function") finish();
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Preview image" })).toBeVisible();
    });
    expect(
      screen.queryByRole("status", { name: "Loading generated history" }),
    ).not.toBeInTheDocument();
  });

  it("previews generated media in a lightbox and pins an image for replay and edit", async () => {
    const user = userEvent.setup();
    const brandId = "11111111-1111-1111-1111-111111111111";
    const runId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
    const imagePath = `${brandId}/${runId}/0.png`;
    mockedResolveAgentMediaUrlsAction.mockImplementation(async (paths) =>
      paths.map((path) => `https://signed.test/${path}`),
    );

    render(
      <AgentDetail
        access={access()}
        agent={activeAgent({
          key: "IMAGE_GENERATOR",
          slug: "graphic-designer",
          name: "Graphic Designer",
        })}
        runHistory={[
          {
            ...runHistory()[0],
            promptExcerpt: "Make a product still.",
            answerExcerpt: "A cinematic product still.",
            imagePaths: [imagePath],
            videoPaths: [],
          },
        ]}
      />,
    );

    await waitFor(() => {
      expect(
        screen.getAllByRole("button", { name: "Preview image" }).length,
      ).toBeGreaterThan(0);
      expect(
        screen.getAllByRole("button", { name: "Edit image" }).length,
      ).toBeGreaterThan(0);
    });

    const historyPreview = screen.getAllByRole("button", { name: "Preview image" })[0];
    expect(historyPreview.querySelector("img")?.getAttribute("src")).toBe(
      `https://signed.test/${brandId}/${runId}/0.thumb.jpg`,
    );

    await user.click(historyPreview);
    expect(screen.getByRole("dialog", { name: "Generated media preview" })).toBeVisible();
    expect(screen.getByRole("img", { name: "Generated media" })).toHaveAttribute(
      "src",
      `https://signed.test/${imagePath}`,
    );

    await user.keyboard("{Escape}");
    await user.click(screen.getAllByRole("button", { name: "Edit image" })[0]);
    expect(
      screen.getByText(/Draw on the picture to comment on an area/i),
    ).toBeVisible();
    expect(screen.getByRole("img", { name: "Selected image preview" })).toBeVisible();
    expect(screen.getAllByRole("button", { name: "Stop editing this image" }).length).toBeGreaterThan(0);
  });

  it("puts the attached image back in the composer with the edit text", async () => {
    const user = userEvent.setup();
    const preview = "data:image/jpeg;base64,YQ==";
    render(
      <AgentDetail
        access={access()}
        agent={activeAgent({
          key: "IMAGE_GENERATOR",
          slug: "graphic-designer",
          name: "Graphic Designer",
        })}
        runHistory={[
          {
            ...runHistory()[0],
            promptExcerpt: "Move the bottle left",
            chatPreviews: [preview],
            answerExcerpt: "Edited 1 image.",
          },
        ]}
      />,
    );

    const editButtons = await screen.findAllByRole("button", { name: "Edit message" });
    await user.click(editButtons[0]);
    expect(screen.getByRole("textbox")).toHaveValue("Move the bottle left");
    expect(screen.getByRole("img", { name: "attachment-1.jpg" })).toHaveAttribute(
      "src",
      preview,
    );
  });

  it("lists every generated file in the media rail", async () => {
    const brandId = "11111111-1111-1111-1111-111111111111";
    const mediaHistory = [0, 1, 2, 3].map((index) => ({
      ...runHistory()[0],
      id: `run-${index}`,
      imagePaths: index % 2 === 0 ? [`${brandId}/run-${index}/0.png`] : [],
      videoPaths: index % 2 === 1 ? [`${brandId}/run-${index}/0.mp4`] : [],
    }));
    mockedResolveAgentMediaUrlsAction.mockImplementation(async (paths) =>
      paths.map((path) => `https://signed.test/${path}`),
    );

    render(
      <AgentDetail
        access={access()}
        agent={activeAgent({
          key: "VIDEO_GENERATOR",
          slug: "director",
          name: "Director",
        })}
        mediaHistory={mediaHistory}
        runHistory={[]}
      />,
    );

    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: "Delete image" })).toHaveLength(2);
      expect(screen.getAllByRole("button", { name: "Delete video" })).toHaveLength(2);
      expect(screen.getAllByRole("button", { name: "Download image" })).toHaveLength(2);
      expect(screen.getAllByRole("button", { name: "Download video" })).toHaveLength(2);
    });
  });

  it("downloads a generated chat image without opening the preview", async () => {
    const user = userEvent.setup();
    const brandId = "11111111-1111-1111-1111-111111111111";
    const imagePath = `${brandId}/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/0.png`;
    mockedResolveAgentMediaUrlsAction.mockImplementation(async (paths) =>
      paths.map((path) => `https://signed.test/${path}`),
    );
    const blob = new Blob(["png"], { type: "image/png" });
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(blob, { status: 200 }),
    );
    const createObjectUrl = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:generated-image");
    const revokeObjectUrl = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => undefined);
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);

    render(
      <AgentDetail
        access={access()}
        agent={activeAgent({
          key: "IMAGE_GENERATOR",
          slug: "graphic-designer",
          name: "Graphic Designer",
        })}
        runHistory={[
          {
            ...runHistory()[0],
            promptExcerpt: "Make a product still.",
            answerExcerpt: "A cinematic product still.",
            imagePaths: [imagePath],
            videoPaths: [],
          },
        ]}
      />,
    );

    try {
      await waitFor(() => {
        expect(
          screen.getAllByRole("button", { name: "Download image" }).length,
        ).toBeGreaterThan(1);
      });
      await user.click(screen.getAllByRole("button", { name: "Download image" })[0]);

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledWith(`https://signed.test/${imagePath}`);
      });
      expect(click).toHaveBeenCalled();
      expect(createObjectUrl).toHaveBeenCalled();
      expect(screen.queryByRole("dialog", { name: "Generated media preview" })).toBeNull();
    } finally {
      fetchMock.mockRestore();
      createObjectUrl.mockRestore();
      revokeObjectUrl.mockRestore();
      click.mockRestore();
    }
  });

  it("pages generated media from the server and pins a file to the top", async () => {
    const user = userEvent.setup();
    const brandId = "11111111-1111-1111-1111-111111111111";
    const pageItems = [0, 1, 2, 3, 4, 5].map((index) => ({
      runId: `run-${index}`,
      path: `${brandId}/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa${index}/0.png`,
      type: "image" as const,
      createdAt: "2026-05-18T08:30:00.000Z",
      pinned: index === 0,
    }));
    mockedResolveAgentMediaUrlsAction.mockImplementation(async (paths) =>
      paths.map((path) => `https://signed.test/${path}`),
    );
    mockedListAgentGeneratedMediaPageAction.mockResolvedValue({
      items: [
        {
          runId: "run-6",
          path: `${brandId}/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb/0.png`,
          type: "image",
          createdAt: "2026-05-18T08:00:00.000Z",
          pinned: false,
        },
      ],
      page: 2,
      pageSize: 6,
      totalCount: 7,
      hasPreviousPage: true,
      hasNextPage: false,
    });

    render(
      <AgentDetail
        access={access()}
        agent={activeAgent({
          key: "IMAGE_GENERATOR",
          slug: "graphic-designer",
          name: "Graphic Designer",
        })}
        generatedMediaPage={{
          items: pageItems,
          page: 1,
          pageSize: 6,
          totalCount: 7,
          hasPreviousPage: false,
          hasNextPage: true,
        }}
        runHistory={[]}
      />,
    );

    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: "Pin image" })).toHaveLength(5);
    });
    expect(screen.getByRole("button", { name: "Unpin image" })).toBeVisible();
    expect(screen.getByText("1 / 2")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => {
      expect(mockedListAgentGeneratedMediaPageAction).toHaveBeenCalledWith({
        agentId: "agent-1",
        page: 2,
      });
    });
    expect(screen.getByText("2 / 2")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Pin image" }));
    await waitFor(() => {
      expect(mockedSetAgentGeneratedMediaPinAction).toHaveBeenCalledWith(
        `${brandId}/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb/0.png`,
        true,
      );
    });
  });

  it("sends an area comment as the edit prompt for the marked picture", async () => {
    const user = userEvent.setup();
    const brandId = "11111111-1111-1111-1111-111111111111";
    const runId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
    const imagePath = `${brandId}/${runId}/0.png`;
    mockedResolveAgentMediaUrlsAction.mockImplementation(async (paths) =>
      paths.map((path) => `https://signed.test/${path}`),
    );
    mockedRunAgentAction.mockResolvedValue({
      status: "success",
      message: "Agent response generated.",
      answer: "Updated the marked area.",
      outcome: "complete",
      runId: "run-edited",
    });

    render(
      <AgentDetail
        access={access()}
        agent={activeAgent({
          key: "IMAGE_GENERATOR",
          slug: "graphic-designer",
          name: "Graphic Designer",
        })}
        runHistory={[
          {
            ...runHistory()[0],
            imagePaths: [imagePath],
            videoPaths: [],
          },
        ]}
      />,
    );

    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: "Edit image" }).length).toBeGreaterThan(0);
    });
    await user.click(screen.getAllByRole("button", { name: "Edit image" })[0]);
    const surface = screen.getByRole("application", { name: "Draw on the picture" });
    surface.getBoundingClientRect = () =>
      ({
        x: 0,
        y: 0,
        left: 0,
        top: 0,
        right: 200,
        bottom: 100,
        width: 200,
        height: 100,
        toJSON() {
          return {};
        },
      }) as DOMRect;
    fireEvent.pointerDown(surface, { clientX: 40, clientY: 20, pointerId: 1 });
    fireEvent.pointerMove(surface, { clientX: 140, clientY: 70, pointerId: 1 });
    fireEvent.pointerUp(surface, { clientX: 140, clientY: 70, pointerId: 1 });
    await user.type(
      screen.getByRole("textbox", { name: "Comment on this area" }),
      "make the sky red",
    );
    await user.click(screen.getByRole("button", { name: "Confirm area" }));
    await user.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(mockedRunAgentAction).toHaveBeenCalled();
    });
    const submitted = mockedRunAgentAction.mock.calls.at(-1)?.[1] as FormData;
    const regions = JSON.parse(String(submitted.get("edit_regions"))) as Array<{
      x: number;
      y: number;
      width: number;
      height: number;
      comment: string;
    }>;
    expect(submitted.get("prompt")).toBe("Edit the marked areas.");
    expect(submitted.get("edit_image_path")).toBe(imagePath);
    expect(regions).toHaveLength(1);
    expect(regions[0]?.comment).toBe("make the sky red");
    expect(regions[0]?.x).toBeCloseTo(0.2);
    expect(regions[0]?.y).toBeCloseTo(0.2);
    expect(regions[0]?.width).toBeCloseTo(0.5);
    expect(regions[0]?.height).toBeCloseTo(0.5);
    expect(
      screen.getByText((_, element) =>
        element?.tagName === "P" &&
        (element.textContent?.includes("outlined area") ?? false) &&
        (element.textContent?.includes("make the sky red") ?? false),
      ),
    ).toBeTruthy();
  });

  it("asks for confirmation before deleting generated media", async () => {
    const user = userEvent.setup();
    const brandId = "11111111-1111-1111-1111-111111111111";
    const runId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
    const imagePath = `${brandId}/${runId}/0.png`;
    mockedResolveAgentMediaUrlsAction.mockImplementation(async (paths) =>
      paths.map((path) => `https://signed.test/${path}`),
    );

    render(
      <AgentDetail
        access={access()}
        agent={activeAgent({
          key: "IMAGE_GENERATOR",
          slug: "graphic-designer",
          name: "Graphic Designer",
        })}
        runHistory={[
          {
            ...runHistory()[0],
            imagePaths: [imagePath],
            videoPaths: [],
          },
        ]}
      />,
    );

    await waitFor(() => {
      expect(
        screen.getAllByRole("button", { name: "Delete image" }).length,
      ).toBeGreaterThan(0);
    });

    await user.click(screen.getAllByRole("button", { name: "Delete image" })[0]);
    expect(screen.getByRole("dialog")).toBeVisible();
    expect(screen.getByText("Delete this image?")).toBeVisible();
    expect(mockedDeleteAgentGeneratedMediaAction).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => {
      expect(mockedDeleteAgentGeneratedMediaAction).toHaveBeenCalledWith(
        imagePath,
      );
    });
  });

  it("focuses the composer when the agent replies", async () => {
    const user = userEvent.setup();
    mockedRunAgentAction.mockResolvedValue({
      status: "success",
      message: "Agent response generated.",
      answer: "Here is the next line.",
      outcome: "complete",
      runId: "run-2",
    });

    render(
      <AgentDetail
        access={access()}
        agent={activeAgent()}
      />,
    );

    const composer = screen.getByRole("textbox");
    await user.type(composer, "Continue the story");
    composer.blur();
    await user.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(screen.getByText("Here is the next line.")).toBeVisible();
    });
    expect(composer).toHaveFocus();
  });

  it("moves the prompt into the chat without a generating label while asking", async () => {
    const user = userEvent.setup();
    mockedRunAgentAction.mockImplementation(() => new Promise(() => {}));

    render(
      <AgentDetail
        access={access()}
        agent={activeAgent({
          key: "IMAGE_GENERATOR",
          slug: "graphic-designer",
          name: "Graphic Designer",
        })}
      />,
    );

    const composer = screen.getByRole("textbox");
    await user.type(composer, "A red balloon on a rooftop");
    await user.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(composer).toHaveValue("");
      expect(screen.getByText("A red balloon on a rooftop")).toBeVisible();
      expect(screen.getByText("Reading the request.")).toBeVisible();
      expect(screen.queryByText("Reading the first skill line.")).not.toBeInTheDocument();
      expect(screen.queryByText(/Generating/)).not.toBeInTheDocument();
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renders activation guidance instead of run controls for inactive agents", () => {
    render(
      <AgentDetail
        access={access()}
        agent={activeAgent({
          entitlementStatus: "LOCKED_BY_BRAIN",
          displayState: "LOCKED_BY_BRAIN",
          isActivatable: false,
          stateMessage:
            "Brand Brain must be ready before this agent can activate.",
        })}
      />,
    );

    expect(screen.getByText("Activation")).toBeVisible();
    expect(screen.getByRole("button", { name: "Activate agent" })).toBeDisabled();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });
});
