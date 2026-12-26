import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

import {
  loadValidatedCampaignSources,
  resolveCampaignEvidenceSource,
} from "@/features/campaign-studio/campaign-source-evidence";
import { createAdminClient } from "@/lib/supabase/admin";

const mockedCreateAdminClient = vi.mocked(createAdminClient);

function builder(result: { data: unknown; error: unknown }) {
  const query: Record<string, unknown> = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    then: (
      onFulfilled: (value: unknown) => unknown,
      onRejected?: (reason: unknown) => unknown,
    ) => Promise.resolve(result).then(onFulfilled, onRejected),
  };
  return query;
}

const sources = [
  { fileId: "file-low", filename: "client-brief.pdf", score: 0.12 },
  { fileId: "file-best", filename: "media-plan.pdf", score: 0.73 },
  { fileId: "file-unscored", filename: "creative-strategy-approved.docx", score: null },
];

describe("Campaign evidence attribution", () => {
  beforeEach(() => vi.clearAllMocks());

  it("canonicalizes an explicit retrieved file id", () => {
    expect(resolveCampaignEvidenceSource("file-best", sources)).toBe("media-plan.pdf");
  });

  it("uses the strongest actually retrieved campaign source when model attribution is omitted", () => {
    expect(resolveCampaignEvidenceSource(null, sources)).toBe("media-plan.pdf");
  });

  it("does not promote weak retrieval into evidence", () => {
    expect(
      resolveCampaignEvidenceSource(null, [
        { fileId: "file-weak", filename: "weak.pdf", score: 0.19 },
      ]),
    ).toBeNull();
  });

  it("accepts an unscored source returned by File Search", () => {
    expect(
      resolveCampaignEvidenceSource(null, [
        { fileId: "file-unscored", filename: "approved.docx", score: null },
      ]),
    ).toBe("approved.docx");
  });

  it("keeps Creative Agent run evidence inside the Brain Build snapshot", async () => {
    const from = vi.fn((table: string) => {
      if (table === "campaign_pilot_brain_build_inputs") {
        return builder({
          data: [{ openai_file_id: "file-build" }],
          error: null,
        });
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    mockedCreateAdminClient.mockReturnValue({ from } as never);

    const result = await loadValidatedCampaignSources({
      campaignId: "campaign-1",
      brainBuildId: "build-1",
      knowledgeSetId: "knowledge-1",
      brainSnapshotOnly: true,
      sources: [
        { fileId: "file-build", filename: "build.pdf", score: 0.8 },
        { fileId: "file-approved", filename: "approved.pdf", score: 0.7 },
        { fileId: "file-knowledge", filename: "knowledge.pdf", score: 0.6 },
      ],
    });

    expect(result.map((source) => source.fileId)).toEqual(["file-build"]);
    expect(from).toHaveBeenCalledTimes(1);
  });

  it("retains approved artifacts for consumers outside Creative Agent runs", async () => {
    const from = vi.fn((table: string) => {
      if (table === "campaign_pilot_brain_build_inputs") {
        return builder({ data: [{ openai_file_id: "file-build" }], error: null });
      }
      if (table === "campaign_approved_knowledge_artifacts") {
        return builder({ data: [{ openai_file_id: "file-approved" }], error: null });
      }
      if (table === "campaign_knowledge_sources") {
        return builder({ data: [{ openai_file_id: "file-knowledge" }], error: null });
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    mockedCreateAdminClient.mockReturnValue({ from } as never);

    const result = await loadValidatedCampaignSources({
      campaignId: "campaign-1",
      brainBuildId: "build-1",
      knowledgeSetId: "knowledge-1",
      sources: [
        { fileId: "file-build", filename: "build.pdf", score: 0.8 },
        { fileId: "file-approved", filename: "approved.pdf", score: 0.7 },
        { fileId: "file-knowledge", filename: "knowledge.pdf", score: 0.6 },
      ],
    });

    expect(result.map((source) => source.fileId)).toEqual([
      "file-build",
      "file-approved",
      "file-knowledge",
    ]);
  });
});
