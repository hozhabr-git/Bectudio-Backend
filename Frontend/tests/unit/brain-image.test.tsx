import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/agents/brain/queries", () => ({
  getBrandBrainWorkspace: vi.fn(),
}));
vi.mock("@/features/agents/brain/llm", () => ({
  generateBrandBrainImageResponse: vi.fn(),
  getBrandBrainModel: vi.fn(() => "gpt-5.4-mini"),
}));
vi.mock("@/features/agents/instructions/queries", () => ({
  getLayeredBrandInstruction: vi.fn(),
}));
vi.mock("@/features/agents/runs/services", () => ({
  getBrandModelDefaults: vi.fn(),
}));
vi.mock("@/features/agents/runs/image-storage", () => ({
  uploadAgentHistoryImage: vi.fn(() => Promise.resolve(Buffer.from("jpeg"))),
  createAgentImageSignedUrls: vi.fn((paths: string[]) =>
    Promise.resolve(paths.map((path) => `signed://${path}`)),
  ),
}));
vi.mock("@/features/brand-assets/generation", () => ({
  getBrandImageReferences: vi.fn(() =>
    Promise.resolve([
      {
        role: "logo",
        name: "Brand logo",
        mimeType: "image/png",
        base64: "TE9HTw==",
        promptHint: null,
      },
    ]),
  ),
  buildBrandImageReferenceInstructions: vi.fn(
    () => "Reference 1 is the exact brand logo.",
  ),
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
vi.mock("@/lib/audit/logAudit", () => ({
  logAudit: vi.fn(() => Promise.resolve()),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(),
}));
vi.mock("@/features/admin/brand-icons/storage", () => ({
  brandIconPublicUrl: vi.fn(() => null),
}));

import { runBrandBrainImage } from "@/features/agents/brain/image";
import {
  generateBrandBrainImageResponse,
  getBrandBrainModel,
} from "@/features/agents/brain/llm";
import { getBrandBrainWorkspace } from "@/features/agents/brain/queries";
import { getLayeredBrandInstruction } from "@/features/agents/instructions/queries";
import { getBrandModelDefaults } from "@/features/agents/runs/services";
import {
  createAgentImageSignedUrls,
  uploadAgentHistoryImage,
} from "@/features/agents/runs/image-storage";
import { recordRunUsage } from "@/features/openrouter/usage";
import { createAdminClient } from "@/lib/supabase/admin";
import type { UserProfile } from "@/features/auth/types";

const mockedWorkspace = vi.mocked(getBrandBrainWorkspace);
const mockedInstruction = vi.mocked(getLayeredBrandInstruction);
const mockedGenerateDirect = vi.mocked(generateBrandBrainImageResponse);
const mockedBrandBrainModel = vi.mocked(getBrandBrainModel);
const mockedDefaults = vi.mocked(getBrandModelDefaults);
const mockedUpload = vi.mocked(uploadAgentHistoryImage);
const mockedSignedUrls = vi.mocked(createAgentImageSignedUrls);
const mockedRecordUsage = vi.mocked(recordRunUsage);
const mockedAdmin = vi.mocked(createAdminClient);
const insertAgentRun = vi.fn();
const updateAgentRun = vi.fn();

function profile(): UserProfile {
  return {
    id: "profile-1",
    auth_user_id: "auth-1",
    email: "owner@example.com",
    full_name: null,
    global_role: "REGISTERED_USER",
  };
}

describe("runBrandBrainImage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockedWorkspace.mockResolvedValue({
      access: {
        brandId: "brand-1",
        brandName: "Helio",
        membershipRole: "OWNER",
        planName: "ADVANCED",
      },
      agent: { id: "agent-1", key: "BRAND_INTEGRATOR_BRAIN", name: "Brand Brain" },
      readiness: {
        isReady: true,
        status: "READY",
        message: "Brand Brain is ready.",
        knowledgeBaseId: "kb-1",
        providerVectorStoreId: "vs",
        syncedFileCount: 1,
      },
    });
    mockedGenerateDirect.mockResolvedValue({
      responseId: "resp-image-1",
      b64Images: ["AAAA"],
      retrievedSources: [
        {
          fileName: "brand.pdf",
          score: 0.8,
          providerFileId: "f1",
          attributes: { chunk_id: "c1", knowledge_file_id: "f1" },
        },
      ],
      displaySources: [{ fileName: "brand.pdf", score: 0.8 }],
      usage: {
        promptTokens: 10,
        completionTokens: 20,
        costCents: 0.1,
        model: "gpt-5.4-mini",
      },
    } as never);
    mockedInstruction.mockResolvedValue("Use a teal palette.");
    mockedDefaults.mockResolvedValue({
      text: "openai/gpt-4o-mini",
      image: "gpt_image_2_6",
    } as never);
    mockedBrandBrainModel.mockReturnValue("gpt-5.4-mini");

    const agentRunsBuilder = {
      insert: insertAgentRun.mockImplementation(() => agentRunsBuilder),
      select: vi.fn(() => agentRunsBuilder),
      single: vi.fn(() => Promise.resolve({ data: { id: "run-img" }, error: null })),
      update: updateAgentRun.mockImplementation(() => agentRunsBuilder),
      eq: vi.fn(() => Promise.resolve({ error: null })),
    };
    const agentsBuilder = {
      select: vi.fn(() => agentsBuilder),
      eq: vi.fn(() => agentsBuilder),
      maybeSingle: vi.fn(() =>
        Promise.resolve({ data: { id: "img-agent" }, error: null }),
      ),
    };
    const brandsBuilder = {
      select: vi.fn(() => brandsBuilder),
      eq: vi.fn(() => brandsBuilder),
      maybeSingle: vi.fn(() =>
        Promise.resolve({ data: { icon_path: null }, error: null }),
      ),
    };
    const from = vi.fn((table: string) => {
      if (table === "agents") return agentsBuilder;
      if (table === "brands") return brandsBuilder;
      return agentRunsBuilder;
    });
    mockedAdmin.mockReturnValue({ from } as never);
  });

  it("runs one direct Responses pipeline and preserves the raw user prompt", async () => {
    const result = await runBrandBrainImage({
      profile: profile(),
      prompt: "A hero banner",
    });

    expect(result).toEqual({
      runId: "run-img",
      imagePrompt: "A hero banner",
      images: ["signed://brand-1/run-img/0.jpg"],
      imagePaths: ["brand-1/run-img/0.jpg"],
      sources: [{ fileName: "brand.pdf", score: 0.8 }],
    });

    expect(mockedGenerateDirect).toHaveBeenCalledTimes(1);
    expect(mockedGenerateDirect).toHaveBeenCalledWith(
      expect.objectContaining({
        prompt: "A hero banner",
        brandId: "brand-1",
        instruction: "Use a teal palette.",
        model: "gpt-5.4-mini",
        aspectRatio: "auto",
        resolution: "auto",
        imageReferences: [
          expect.objectContaining({
            role: "logo",
            base64: "TE9HTw==",
          }),
        ],
      }),
    );
    expect(insertAgentRun).toHaveBeenCalledWith(
      expect.objectContaining({
        input: expect.objectContaining({
          prompt: "A hero banner",
          generation_pipeline: "responses_direct",
          orchestration_model: "gpt-5.4-mini",
        }),
      }),
    );
    expect(updateAgentRun).toHaveBeenCalledWith(
      expect.objectContaining({
        output: expect.objectContaining({
          image_prompt: "A hero banner",
          image_prompt_source: "user",
          generation_pipeline: "responses_direct",
          text_model: "gpt-5.4-mini",
        }),
      }),
    );
    // Image stored under the run id path.
    expect(mockedUpload).toHaveBeenCalledWith(
      expect.objectContaining({ storagePath: "brand-1/run-img/0.jpg" }),
    );
    expect(mockedSignedUrls).toHaveBeenCalledWith(["brand-1/run-img/0.jpg"]);
    // One API response and one combined usage settlement replace the old
    // optimizer + image pair.
    expect(mockedRecordUsage).toHaveBeenCalledTimes(1);
    expect(mockedRecordUsage).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "IMAGE",
        model: "gpt-5.4-mini",
        imageCount: 1,
      }),
    );
  });
});
