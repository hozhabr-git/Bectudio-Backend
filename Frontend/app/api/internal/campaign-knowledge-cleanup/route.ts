import { timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";

import { processPendingCampaignKnowledgeCleanup } from "@/features/campaign-studio/campaign-knowledge-cleanup-worker";
import { readTrimmedRuntimeEnv } from "@/lib/env/runtime";
import { logServerError } from "@/lib/logging/server";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

function hasWorkerAuthorization(request: Request) {
  const secret =
    readTrimmedRuntimeEnv("CAMPAIGN_BRAIN_WORKER_SECRET") ||
    readTrimmedRuntimeEnv("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = request.headers.get("authorization")?.trim();
  if (!secret || !authorization) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(authorization);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export async function POST(request: Request) {
  if (!hasWorkerAuthorization(request)) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  try {
    const result = await processPendingCampaignKnowledgeCleanup();
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    logServerError({
      label: "[campaign-studio] Campaign knowledge cleanup worker failed",
      error,
    });
    return NextResponse.json(
      { error: "Campaign knowledge cleanup worker could not run." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
