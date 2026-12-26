import "server-only";

import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import type { PaginationInput, PaginationState } from "@/lib/pagination";
import { toSupabaseRange } from "@/lib/pagination";
import { logServerError } from "@/lib/logging/server";

export type ActivityEventInput = {
  event: string;
  area: string;
  userId?: string | null;
  userEmail?: string | null;
  brandId?: string | null;
  brandName?: string | null;
  stepKey?: string | null;
  stepLabel?: string | null;
  detail?: Record<string, string | number | boolean | null> | null;
};

export type ActivityEventRecord = {
  id: number;
  createdAt: string;
  event: string;
  area: string;
  userId: string | null;
  userEmail: string | null;
  brandId: string | null;
  brandName: string | null;
  stepKey: string | null;
  stepLabel: string | null;
  detail: Record<string, unknown>;
};

type ActivityRow = {
  id: number;
  created_at: string;
  event: string;
  area: string;
  user_id: string | null;
  user_email: string | null;
  brand_id: string | null;
  brand_name: string | null;
  step_key: string | null;
  step_label: string | null;
  detail: string;
};

const SCHEMA = `
create table if not exists activity_events (
  id integer primary key autoincrement,
  created_at text not null,
  event text not null,
  area text not null,
  user_id text,
  user_email text,
  brand_id text,
  brand_name text,
  step_key text,
  step_label text,
  detail text not null default '{}'
);
create index if not exists activity_events_created_at on activity_events(id desc);
create index if not exists activity_events_brand on activity_events(brand_id, id desc);
create index if not exists activity_events_area on activity_events(area, id desc);
`;

let cached: { file: string; db: DatabaseSync } | null = null;

export function activityDatabasePath() {
  const configured = process.env.ACTIVITY_LOG_DATABASE_PATH?.trim();
  if (configured) return configured;
  return path.join(process.cwd(), "data", "activity-log.sqlite");
}

function database() {
  const file = activityDatabasePath();
  if (cached?.file === file) return cached.db;
  cached?.db.close();
  if (file !== ":memory:") {
    fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  }
  const db = new DatabaseSync(file);
  if (file !== ":memory:") {
    db.exec("pragma journal_mode = WAL");
  }
  db.exec(SCHEMA);
  cached = { file, db };
  return db;
}

export function resetActivityLogStore() {
  cached?.db.close();
  cached = null;
}

function clean(value: string | null | undefined) {
  const text = value?.trim() ?? "";
  return text || null;
}

export function recordActivity(input: ActivityEventInput) {
  try {
    database()
      .prepare(
        `insert into activity_events (
          created_at, event, area, user_id, user_email, brand_id, brand_name, step_key, step_label, detail
        ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        new Date().toISOString(),
        input.event.trim(),
        input.area.trim(),
        clean(input.userId),
        clean(input.userEmail),
        clean(input.brandId),
        clean(input.brandName),
        clean(input.stepKey),
        clean(input.stepLabel),
        JSON.stringify(input.detail ?? {}),
      );
    return true;
  } catch (error) {
    logServerError({
      label: "[activity-log] write failed",
      error,
      metadata: { event: input.event, area: input.area },
    });
    return false;
  }
}

function toRecord(row: ActivityRow): ActivityEventRecord {
  let detail: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(row.detail) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      detail = parsed as Record<string, unknown>;
    }
  } catch {
    detail = {};
  }
  return {
    id: row.id,
    createdAt: row.created_at,
    event: row.event,
    area: row.area,
    userId: row.user_id,
    userEmail: row.user_email,
    brandId: row.brand_id,
    brandName: row.brand_name,
    stepKey: row.step_key,
    stepLabel: row.step_label,
    detail,
  };
}

export function listActivityEvents({
  pagination,
  query = "",
  area = "",
}: {
  pagination?: PaginationInput;
  query?: string;
  area?: string;
}): { events: ActivityEventRecord[]; pagination: PaginationState } {
  const range = toSupabaseRange(pagination);
  const needle = query.trim().toLowerCase();
  const like = `%${needle}%`;
  const areaFilter = area.trim();
  const db = database();
  const where = `
    where (? = '' or lower(coalesce(brand_name, '')) like ? or lower(coalesce(user_email, '')) like ?)
      and (? = '' or area = ?)
  `;
  const filters = [needle, like, like, areaFilter, areaFilter];
  const totalRow = db
    .prepare(`select count(*) as total from activity_events ${where}`)
    .get(...filters) as { total: number } | undefined;
  const rows = db
    .prepare(
      `select id, created_at, event, area, user_id, user_email, brand_id, brand_name, step_key, step_label, detail
       from activity_events
       ${where}
       order by id desc
       limit ? offset ?`,
    )
    .all(...filters, range.pageSize, range.from) as ActivityRow[];
  const total = Number(totalRow?.total ?? 0);
  return {
    events: rows.map(toRecord),
    pagination: {
      page: range.page,
      pageSize: range.pageSize,
      hasPreviousPage: range.page > 1,
      hasNextPage: range.from + rows.length < total,
    },
  };
}
