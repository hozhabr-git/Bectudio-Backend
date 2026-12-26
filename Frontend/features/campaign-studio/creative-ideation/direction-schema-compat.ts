import "server-only";

import {
  isCreativeFoundationSectionKey,
  type CreativeDirection,
} from "@/features/campaign-studio/creative-ideation/types";
import { isMissingColumnError } from "@/lib/supabase/errors";

export const commonDirectionColumns =
  "id, section_key, title, content, origin, source_message_id, created_at, updated_at";
export const approvedDirectionColumns =
  "id, section_key, title, content, origin, approved_at, approved_by, source_message_id, created_at, updated_at";
export const legacyDirectionColumns =
  "id, section_key, title, content, origin, development_state, is_selected, source_message_id, created_at, updated_at";

type ApprovedDirectionSchemaSupport = "UNKNOWN" | "AVAILABLE" | "LEGACY";

let approvedDirectionSchemaSupport: ApprovedDirectionSchemaSupport = "UNKNOWN";

export function preferredDirectionReadColumns() {
  return approvedDirectionSchemaSupport === "LEGACY"
    ? legacyDirectionColumns
    : approvedDirectionColumns;
}

export function recordDirectionReadSchemaResult(error: unknown) {
  if (!error) {
    if (approvedDirectionSchemaSupport === "UNKNOWN") {
      approvedDirectionSchemaSupport = "AVAILABLE";
    }
    return false;
  }
  if (!isApprovedDirectionSchemaUnavailable(error)) return false;
  approvedDirectionSchemaSupport = "LEGACY";
  return true;
}

export type DirectionSchemaRow = {
  id: string;
  section_key: string;
  title: string | null;
  content: string;
  origin: CreativeDirection["origin"];
  approved_at?: string | null;
  approved_by?: string | null;
  development_state?: "EXPLORED" | "REFINED";
  is_selected?: boolean;
  source_message_id: string | null;
  created_at: string;
  updated_at: string;
};

export function directionFromSchemaRow(
  row: DirectionSchemaRow,
): CreativeDirection | null {
  if (!isCreativeFoundationSectionKey(row.section_key)) return null;

  const hasApprovedColumns =
    Object.hasOwn(row, "approved_at") || Object.hasOwn(row, "approved_by");
  const legacyApproved =
    row.is_selected === true && row.development_state === "REFINED";

  return {
    id: row.id,
    sectionKey: row.section_key,
    title: row.title,
    content: row.content,
    origin: row.origin,
    approvedAt: hasApprovedColumns
      ? (row.approved_at ?? null)
      : legacyApproved
        ? row.updated_at
        : null,
    approvedBy: hasApprovedColumns ? (row.approved_by ?? null) : null,
    sourceMessageId: row.source_message_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function isApprovedDirectionSchemaUnavailable(error: unknown) {
  if (!isMissingColumnError(error) || !error || typeof error !== "object") {
    return false;
  }
  const message = String((error as { message?: unknown }).message ?? "")
    .toLowerCase();
  return (
    message.includes("campaign_creative_directions") &&
    (message.includes("approved_at") || message.includes("approved_by"))
  );
}

export function isApprovedDirectionRpcUnavailable(
  error: unknown,
  functionName: string,
) {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { code?: string; message?: string };
  if (
    candidate.code !== "PGRST202" &&
    candidate.code !== "42883"
  ) {
    return false;
  }
  return (candidate.message ?? "").toLowerCase().includes(functionName);
}

export function isLegacyDirectionInsertRequired(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const candidate = error as {
    code?: string;
    details?: string;
    message?: string;
  };
  if (candidate.code !== "23502") return false;
  const description = `${candidate.message ?? ""} ${candidate.details ?? ""}`
    .toLowerCase();
  return description.includes("development_state");
}
