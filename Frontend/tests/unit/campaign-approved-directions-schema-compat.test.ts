import { describe, expect, it } from "vitest";

import {
  directionFromSchemaRow,
  isApprovedDirectionRpcUnavailable,
  isApprovedDirectionSchemaUnavailable,
  type DirectionSchemaRow,
} from "@/features/campaign-studio/creative-ideation/direction-schema-compat";

const baseRow: DirectionSchemaRow = {
  id: "00000000-0000-4000-8000-000000000001",
  section_key: "BIG_IDEA",
  title: "A direction",
  content: "A human-approved campaign direction.",
  origin: "USER",
  source_message_id: null,
  created_at: "2026-08-15T10:00:00.000Z",
  updated_at: "2026-08-15T11:00:00.000Z",
};

describe("Approved Direction rolling-schema compatibility", () => {
  it("uses server-authoritative approval metadata when the new schema exists", () => {
    expect(
      directionFromSchemaRow({
        ...baseRow,
        approved_at: "2026-08-15T10:30:00.000Z",
        approved_by: "00000000-0000-4000-8000-000000000099",
      }),
    ).toMatchObject({
      approvedAt: "2026-08-15T10:30:00.000Z",
      approvedBy: "00000000-0000-4000-8000-000000000099",
    });
  });

  it("maps only selected and refined legacy rows to Approved", () => {
    expect(
      directionFromSchemaRow({
        ...baseRow,
        development_state: "REFINED",
        is_selected: true,
      }),
    ).toMatchObject({ approvedAt: baseRow.updated_at, approvedBy: null });

    expect(
      directionFromSchemaRow({
        ...baseRow,
        development_state: "EXPLORED",
        is_selected: true,
      }),
    ).toMatchObject({ approvedAt: null, approvedBy: null });

    expect(
      directionFromSchemaRow({
        ...baseRow,
        development_state: "REFINED",
        is_selected: false,
      }),
    ).toMatchObject({ approvedAt: null, approvedBy: null });
  });

  it("recognizes only the expected missing approval columns", () => {
    expect(
      isApprovedDirectionSchemaUnavailable({
        code: "42703",
        message:
          "column campaign_creative_directions.approved_at does not exist",
      }),
    ).toBe(true);
    expect(
      isApprovedDirectionSchemaUnavailable({
        code: "42703",
        message: "column another_table.approved_at does not exist",
      }),
    ).toBe(false);
    expect(
      isApprovedDirectionSchemaUnavailable({
        code: "42501",
        message: "permission denied",
      }),
    ).toBe(false);
  });

  it("recognizes only the expected unavailable approval RPC", () => {
    expect(
      isApprovedDirectionRpcUnavailable(
        {
          code: "PGRST202",
          message:
            "Could not find the function public.approve_campaign_creative_direction_atomic",
        },
        "approve_campaign_creative_direction_atomic",
      ),
    ).toBe(true);
    expect(
      isApprovedDirectionRpcUnavailable(
        { code: "PGRST202", message: "another function is unavailable" },
        "approve_campaign_creative_direction_atomic",
      ),
    ).toBe(false);
  });
});
