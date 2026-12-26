import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createAdminClient: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: mocks.createAdminClient,
}));

import {
  executionAssetRevisionSchemaUnavailableMessage,
  getExecutionAssetRevisionSchemaState,
  requireExecutionAssetRevisionSchema,
} from "@/features/campaign-studio/proposal-builder/execution-asset-revisions";

function probe(result: { data: unknown[] | null; error: unknown }) {
  const builder = {
    limit: vi.fn(),
    select: vi.fn(),
    then: (resolve: (value: typeof result) => unknown) =>
      Promise.resolve(result).then(resolve),
  };
  builder.limit.mockReturnValue(builder);
  builder.select.mockReturnValue(builder);
  return builder;
}

describe("Campaign execution Asset revision schema capability", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reports READY when both revision columns are available", async () => {
    const assetProbe = probe({ data: [], error: null });
    const evaluationProbe = probe({ data: [], error: null });
    const admin = {
      from: vi.fn((table: string) =>
        table === "campaign_execution_assets" ? assetProbe : evaluationProbe,
      ),
    };

    await expect(getExecutionAssetRevisionSchemaState(admin as never)).resolves.toEqual({
      state: "READY",
    });
  });

  it.each([
    {
      code: "42703",
      message: "column campaign_execution_assets.version_state does not exist",
    },
    {
      code: "PGRST204",
      message:
        "Could not find the 'execution_asset_content_hash' column of 'campaign_execution_asset_evaluations' in the schema cache",
    },
  ])("returns a sanitized read-only state for $code", async (error) => {
    const assetProbe = probe({
      data: [],
      error: error.code === "42703" ? error : null,
    });
    const evaluationProbe = probe({
      data: [],
      error: error.code === "PGRST204" ? error : null,
    });
    const admin = {
      from: vi.fn((table: string) =>
        table === "campaign_execution_assets" ? assetProbe : evaluationProbe,
      ),
    };

    await expect(getExecutionAssetRevisionSchemaState(admin as never)).resolves.toEqual({
      state: "READ_ONLY",
      message: executionAssetRevisionSchemaUnavailableMessage,
    });
  });

  it("does not hide unrelated database failures", async () => {
    const unrelated = { code: "42501", message: "permission denied" };
    const admin = {
      from: vi.fn((table: string) =>
        table === "campaign_execution_assets"
          ? probe({ data: [], error: unrelated })
          : probe({ data: [], error: null }),
      ),
    };

    await expect(
      getExecutionAssetRevisionSchemaState(admin as never),
    ).rejects.toBe(unrelated);
  });

  it("blocks server actions before writes when the capability is unavailable", async () => {
    const admin = {
      from: vi.fn((table: string) =>
        table === "campaign_execution_assets"
          ? probe({
              data: [],
              error: {
                code: "42703",
                message:
                  "column campaign_execution_assets.version_state does not exist",
              },
            })
          : probe({ data: [], error: null }),
      ),
    };
    mocks.createAdminClient.mockReturnValue(admin);

    await expect(requireExecutionAssetRevisionSchema()).rejects.toMatchObject({
      name: "DomainError",
      code: "EXECUTION_ASSET_REVISION_SCHEMA_UNAVAILABLE",
      message: executionAssetRevisionSchemaUnavailableMessage,
    });
  });
});
