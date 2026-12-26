import { NextResponse } from "next/server";

import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import { requireUserProfile } from "@/features/auth/queries";
import { getBrandAiBudgetSummary } from "@/features/openrouter/usage";
import { ROUTES } from "@/lib/routes";

export const dynamic = "force-dynamic";

export async function GET() {
  const { profile } = await requireUserProfile(ROUTES.usage);
  const access = await getBrandAccessSummaryForProfile(profile.id);

  if (access.status !== "ACTIVE_ACCESS" || !access.brandId) {
    return NextResponse.json(
      { message: "Active brand access is required." },
      { status: 403 },
    );
  }

  const aiBudget = await getBrandAiBudgetSummary(access.brandId);
  return NextResponse.json(
    { aiBudget },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
