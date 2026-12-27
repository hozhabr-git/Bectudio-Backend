import { NextResponse } from "next/server";

import { isDomainError } from "@/lib/errors";
import { requireVoiceApiProfile } from "@/lib/voice/api-auth";
import { voiceProviderStatus } from "@/lib/voice/config";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireVoiceApiProfile();
  if ("error" in auth) return auth.error;

  try {
    return NextResponse.json(voiceProviderStatus(), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    const message = isDomainError(error)
      ? error.message
      : "Voice provider configuration is invalid.";
    return NextResponse.json({ message }, { status: 500 });
  }
}
