import { NextResponse } from "next/server";

import { isDomainError } from "@/lib/errors";
import { logServerError } from "@/lib/logging/server";
import {
  checkRequestRateLimit,
  RATE_LIMITED_MESSAGE,
} from "@/lib/rate-limit";
import { getRequestLocale } from "@/lib/i18n/get-locale";
import { translate } from "@/lib/i18n/translate";
import { requireVoiceApiProfile } from "@/lib/voice/api-auth";
import { transcribeAnswerSpeech } from "@/lib/voice/stt";

export const dynamic = "force-dynamic";

const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

export async function POST(request: Request) {
  const auth = await requireVoiceApiProfile();
  if ("error" in auth) return auth.error;

  const rateLimit = await checkRequestRateLimit({
    bucket: "voice.transcribe",
    identifiers: [auth.profile.id],
    limit: 120,
    windowSeconds: 60 * 60,
  });
  if (!rateLimit.allowed) {
    return NextResponse.json({ message: RATE_LIMITED_MESSAGE }, { status: 429 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json(
      { message: "The spoken answer could not be read." },
      { status: 400 },
    );
  }

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json(
      { message: "A spoken answer recording is required." },
      { status: 400 },
    );
  }
  if (file.size > MAX_AUDIO_BYTES) {
    return NextResponse.json(
      { message: "That recording is too long." },
      { status: 400 },
    );
  }

  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    const locale = await getRequestLocale();
    const requestedLanguage = form.get("language");
    const language =
      requestedLanguage === "fa" || requestedLanguage === "en"
        ? requestedLanguage
        : locale === "fa"
          ? "fa"
          : "en";
    const result = await transcribeAnswerSpeech({
      bytes,
      mimeType: file.type || "audio/webm",
      filename: file.name || "answer.webm",
      language,
    });
    return NextResponse.json(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (isDomainError(error) && error.code === "provider_config") {
      return NextResponse.json({ message: error.message }, { status: 400 });
    }
    const locale = await getRequestLocale().catch(() => "fa" as const);
    if (isDomainError(error) && error.code === "voice_browser") {
      return NextResponse.json(
        { message: error.message, provider: "browser" },
        { status: 409 },
      );
    }
    logServerError({ label: "voice.transcribe", error });
    return NextResponse.json(
      { message: translate(locale, "voice.transcribeFailed") },
      { status: 502 },
    );
  }
}
