import { NextResponse } from "next/server";

import { isDomainError } from "@/lib/errors";
import { logServerError } from "@/lib/logging/server";
import {
  checkRequestRateLimit,
  RATE_LIMITED_MESSAGE,
} from "@/lib/rate-limit";
import { requireVoiceApiProfile } from "@/lib/voice/api-auth";
import { synthesizeQuestionSpeech } from "@/lib/voice/tts";

export const dynamic = "force-dynamic";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export async function POST(request: Request) {
  const auth = await requireVoiceApiProfile();
  if ("error" in auth) return auth.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Voice request body is invalid." },
      { status: 400 },
    );
  }

  const text = isRecord(body) && typeof body.text === "string" ? body.text.trim() : "";
  if (!text) {
    return NextResponse.json(
      { message: "A question is required." },
      { status: 400 },
    );
  }
  if (text.length > 4000) {
    return NextResponse.json(
      { message: "That question is too long to speak." },
      { status: 400 },
    );
  }

  const rateLimit = await checkRequestRateLimit({
    bucket: "voice.speak",
    identifiers: [auth.profile.id],
    limit: 180,
    windowSeconds: 60 * 60,
  });
  if (!rateLimit.allowed) {
    return NextResponse.json({ message: RATE_LIMITED_MESSAGE }, { status: 429 });
  }

  try {
    const audio = await synthesizeQuestionSpeech(text);
    return new NextResponse(audio.bytes, {
      status: 200,
      headers: {
        "Content-Type": audio.contentType,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (isDomainError(error) && error.code === "provider_config") {
      return NextResponse.json({ message: error.message }, { status: 400 });
    }
    if (isDomainError(error) && error.code === "voice_browser") {
      return NextResponse.json(
        { message: error.message, provider: "browser" },
        { status: 409 },
      );
    }
    logServerError({ label: "voice.speak", error });
    const message = isDomainError(error)
      ? error.message
      : "The question could not be spoken.";
    return NextResponse.json({ message }, { status: 502 });
  }
}
