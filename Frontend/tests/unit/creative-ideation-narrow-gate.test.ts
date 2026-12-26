import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

import { requireEditableCreativeBrief } from "@/features/campaign-studio/creative-ideation/services";
import { createAdminClient } from "@/lib/supabase/admin";

const campaignId = "11111111-1111-4111-8111-111111111111";
const briefId = "22222222-2222-4222-8222-222222222222";
const brandId = "33333333-3333-4333-8333-333333333333";
const brainBuildId = "44444444-4444-4444-8444-444444444444";

let campaign: Record<string, unknown> | null;
let brainBuild: Record<string, unknown> | null;
let selectedColumns: string[];
let roundtrips: number;

function resultBuilder(data: unknown) {
  return {
    select(columns: string) {
      selectedColumns.push(columns);
      return this;
    },
    eq() {
      return this;
    },
    async maybeSingle() {
      roundtrips += 1;
      return { data, error: null };
    },
  };
}

const admin = {
  from(table: string) {
    if (table !== "campaign_pilots") {
      throw new Error(`Unexpected table: ${table}`);
    }
    return resultBuilder(campaign);
  },
  rpc(name: string) {
    if (name !== "get_current_applicable_campaign_brain_build") {
      throw new Error(`Unexpected RPC: ${name}`);
    }
    return resultBuilder(brainBuild);
  },
};

beforeEach(() => {
  campaign = {
    id: campaignId,
    brand_id: brandId,
    campaign_creative_briefs: [{ id: briefId, status: "DRAFT" }],
  };
  brainBuild = {
    brain_build_id: brainBuildId,
    build_number: 3,
    vector_store_id: "vs_campaign",
  };
  selectedColumns = [];
  roundtrips = 0;
  vi.mocked(createAdminClient).mockReturnValue(admin as never);
});

describe("requireEditableCreativeBrief narrow gate", () => {
  it("authorizes a draft with one combined campaign/brief read and one Brain Build read", async () => {
    const editable = await requireEditableCreativeBrief(campaignId);

    expect(editable).toEqual({
      brief: { id: briefId, status: "DRAFT" },
      knowledgeSet: {
        brainBuildId,
        brainBuildNumber: 3,
        vectorStoreId: "vs_campaign",
      },
    });
    expect(roundtrips).toBe(2);
    expect(selectedColumns).toContain(
      "id, brand_id, campaign_creative_briefs(id, status)",
    );
    expect(selectedColumns.join(",")).not.toMatch(/approved_at|approved_by/);
  });

  it("keeps the locked outcome when no applicable Brain Build exists", async () => {
    brainBuild = null;

    await expect(requireEditableCreativeBrief(campaignId)).rejects.toMatchObject({
      code: "CREATIVE_BRIEF_LOCKED",
    });
    expect(roundtrips).toBe(2);
  });

  it("keeps an approved brief read-only", async () => {
    campaign = {
      id: campaignId,
      brand_id: brandId,
      campaign_creative_briefs: [{ id: briefId, status: "APPROVED" }],
    };

    await expect(requireEditableCreativeBrief(campaignId)).rejects.toMatchObject({
      code: "CREATIVE_BRIEF_APPROVED",
    });
    expect(roundtrips).toBe(2);
  });

  it("keeps the locked check ahead of the read-only check", async () => {
    campaign = {
      id: campaignId,
      brand_id: brandId,
      campaign_creative_briefs: [{ id: briefId, status: "APPROVED" }],
    };
    brainBuild = null;

    await expect(requireEditableCreativeBrief(campaignId)).rejects.toMatchObject({
      code: "CREATIVE_BRIEF_LOCKED",
    });
    expect(roundtrips).toBe(2);
  });

  it("keeps a missing campaign indistinguishable from a missing Strategy", async () => {
    campaign = null;

    await expect(requireEditableCreativeBrief(campaignId)).rejects.toMatchObject({
      code: "CREATIVE_BRIEF_NOT_FOUND",
    });
    expect(roundtrips).toBe(2);
  });
});
