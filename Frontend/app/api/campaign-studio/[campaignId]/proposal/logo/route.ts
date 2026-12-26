import { NextResponse } from "next/server";

import {
  proposalWorkflowFailure,
  uploadProposalLogo,
} from "@/features/campaign-studio/proposal-builder/proposal-workflow";
import { isUuid } from "@/lib/utils";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ campaignId: string }> },
) {
  const { campaignId } = await params;
  if (!isUuid(campaignId)) {
    return NextResponse.json({ ok: false, message: "Campaign could not be verified." }, { status: 400 });
  }

  try {
    const formData = await request.formData();
    const kind = formData.get("kind");
    const file = formData.get("file");
    if (!(file instanceof File) || (kind !== "brand" && kind !== "kanoon")) {
      return NextResponse.json({ ok: false, message: "Choose a PNG logo first." }, { status: 400 });
    }
    await uploadProposalLogo({ campaignId, kind, file });
    return NextResponse.json({ ok: true, message: "Logo saved securely for the final renderer." });
  } catch (error) {
    return NextResponse.json({ ok: false, message: proposalWorkflowFailure(error) }, { status: 400 });
  }
}
