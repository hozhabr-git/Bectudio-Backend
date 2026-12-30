import { backendProviderFetch } from "@/lib/backend/provider-fetch";
import "server-only";

import { resolveProviderApiKey } from "@/features/provider-settings/runtime";
import { getOpenRouterRequestHeaders } from "@/lib/openrouter/client";
import { DomainError } from "@/lib/errors";
import { logServerError } from "@/lib/logging/server";
import {
  readVoiceRuntimeConfig,
  type VoiceSttProvider,
} from "@/lib/voice/config";

export type TranscribedSpeech = {
  text: string;
};

async function optionalProviderKey(provider: string) {
  try { return await resolveProviderApiKey(provider); }
  catch (error) { if (error instanceof DomainError && error.code === "provider_config") return ""; throw error; }
}
async function openaiApiKey() { return resolveProviderApiKey("OPENAI"); }

function audioFormat(mimeType: string, filename: string) {
  const source = `${mimeType} ${filename}`.toLowerCase();
  if (source.includes("wav")) return "wav";
  if (source.includes("mpeg") || source.includes("mp3")) return "mp3";
  if (source.includes("mp4") || source.includes("m4a")) return "m4a";
  if (source.includes("ogg")) return "ogg";
  if (source.includes("flac")) return "flac";
  if (source.includes("aac")) return "aac";
  return "webm";
}

async function transcribeOpenRouter(
  bytes: Buffer,
  mimeType: string,
  filename: string,
  model: string,
  language?: string,
): Promise<TranscribedSpeech> {
  const apiKey = await resolveProviderApiKey("OPENROUTER");
  const response = await backendProviderFetch("https://openrouter.ai/api/v1/audio/transcriptions", {
    method: "POST",
    signal: AbortSignal.timeout(60000),
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...getOpenRouterRequestHeaders(),
    },
    body: JSON.stringify({
      model,
      ...(language ? { language } : {}),
      input_audio: {
        data: bytes.toString("base64"),
        format: audioFormat(mimeType, filename),
      },
    }),
  });

  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 300);
    logServerError({
      label: "voice.stt.openrouter",
      error: new Error(`OpenRouter STT failed (${response.status}): ${detail}`),
    });
    throw new DomainError(
      "voice_stt",
      "The spoken answer could not be transcribed.",
    );
  }

  const payload = (await response.json()) as { text?: string };
  return { text: payload.text?.trim() ?? "" };
}

async function transcribeOpenAICompatible({
  url,
  apiKey,
  model,
  bytes,
  mimeType,
  filename,
  language,
}: {
  url: string;
  apiKey: string;
  model: string;
  bytes: Buffer;
  mimeType: string;
  filename: string;
  language?: string;
}): Promise<TranscribedSpeech> {
  const form = new FormData();
  form.set("model", model);
  if (language) {
    if (model === "gpt-transcribe") form.set("languages[]", language);
    else form.set("language", language);
  }
  if (language === "fa") {
    form.set(
      "prompt",
      "گفتار فارسی در پاسخ به پرسشنامه برند است. متن را با خط فارسی و نشانه‌گذاری طبیعی بنویس.",
    );
  }
  form.set(
    "file",
    new File([new Uint8Array(bytes)], filename, { type: mimeType || "audio/webm" }),
  );

  const response = await backendProviderFetch(url, {
    method: "POST",
    signal: AbortSignal.timeout(60000),
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });

  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 300);
    logServerError({
      label: "voice.stt.compatible",
      error: new Error(`Speech transcription failed (${response.status}): ${detail}`),
    });
    throw new DomainError(
      "voice_stt",
      "The spoken answer could not be transcribed.",
    );
  }

  const payload = (await response.json()) as { text?: string };
  return { text: payload.text?.trim() ?? "" };
}

async function transcribeElevenLabs(
  bytes: Buffer,
  mimeType: string,
  filename: string,
  model: string,
  language?: string,
): Promise<TranscribedSpeech> {
  const apiKey = await resolveProviderApiKey("ELEVENLABS");
  const form = new FormData();
  form.set("model_id", model);
  form.set(
    "file",
    new File([new Uint8Array(bytes)], filename, { type: mimeType || "audio/webm" }),
  );
  form.set("tag_audio_events", "false");
  if (language) form.set("language_code", language);

  const response = await backendProviderFetch("https://api.elevenlabs.io/v1/speech-to-text", {
    method: "POST",
    signal: AbortSignal.timeout(60000),
    headers: { "xi-api-key": apiKey },
    body: form,
  });

  if (!response.ok) {
    throw new DomainError(
      "voice_stt",
      "The spoken answer could not be transcribed with ElevenLabs.",
    );
  }

  const payload = (await response.json()) as { text?: string };
  return { text: payload.text?.trim() ?? "" };
}

async function transcribeWhisper(
  bytes: Buffer,
  mimeType: string,
  filename: string,
  model: string,
  language?: string,
): Promise<TranscribedSpeech> {
  const openaiKey = await optionalProviderKey("OPENAI");
  if (openaiKey) {
    const whisperModel = model.includes("/") ? "whisper-1" : model || "whisper-1";
    return transcribeOpenAICompatible({
      url: "https://api.openai.com/v1/audio/transcriptions",
      apiKey: openaiKey,
      model: whisperModel === "gpt-transcribe" ? "whisper-1" : whisperModel,
      bytes,
      mimeType,
      filename,
      language,
    });
  }

  if (await optionalProviderKey("OPENROUTER")) {
    return transcribeOpenRouter(
      bytes,
      mimeType,
      filename,
      model.includes("/") ? model : "openai/whisper-1",
      language,
    );
  }

  const groqKey = await optionalProviderKey("GROQ");
  if (groqKey) {
    return transcribeOpenAICompatible({
      url: "https://api.groq.com/openai/v1/audio/transcriptions",
      apiKey: groqKey,
      model: model.includes("whisper") ? model : "whisper-large-v3",
      bytes,
      mimeType,
      filename,
      language,
    });
  }

  throw new DomainError(
    "provider_config",
    "No speech transcription key is available for this brand. Configure an enabled speech provider in the brand’s API key settings.",
  );
}

export async function transcribeAnswerSpeech({
  bytes,
  mimeType,
  filename,
  language,
}: {
  bytes: Buffer;
  mimeType: string;
  filename: string;
  language?: string;
}): Promise<TranscribedSpeech> {
  const config = readVoiceRuntimeConfig();
  const provider: VoiceSttProvider = config.sttProvider;

  if (provider === "browser") {
    throw new DomainError(
      "voice_browser",
      "This environment uses browser speech recognition.",
    );
  }


  const transcribePrimary = async () => {
    if (provider === "openrouter") {
      return transcribeOpenRouter(bytes, mimeType, filename, config.sttModel, language);
    }
    if (provider === "elevenlabs") {
      return transcribeElevenLabs(bytes, mimeType, filename, config.sttModel, language);
    }
    if (provider === "groq") {
      return transcribeOpenAICompatible({
        url: "https://api.groq.com/openai/v1/audio/transcriptions",
        apiKey: await resolveProviderApiKey("GROQ"),
        model: config.sttModel,
        bytes,
        mimeType,
        filename,
        language,
      });
    }
    if (provider === "openai") {
      const apiKey = await openaiApiKey();
      return transcribeOpenAICompatible({
        url: "https://api.openai.com/v1/audio/transcriptions",
        apiKey,
        model: config.sttModel,
        bytes,
        mimeType,
        filename,
        language,
      });
    }

    return transcribeWhisper(bytes, mimeType, filename, config.sttModel, language);
  };

  try {
    return await transcribePrimary();
  } catch (error) {
    logServerError({ label: "voice.stt.primary", error });
    if (provider === "openrouter" && language) {
      try {
        return await transcribeOpenRouter(
          bytes,
          mimeType,
          filename,
          config.sttModel,
        );
      } catch (retryError) {
        logServerError({ label: "voice.stt.retry", error: retryError });
      }
    }

    if (
      provider !== "openrouter" &&
      await optionalProviderKey("OPENROUTER")
    ) {
      try {
        return await transcribeOpenRouter(
          bytes,
          mimeType,
          filename,
          "openai/gpt-transcribe",
          language,
        );
      } catch (fallbackError) {
        logServerError({ label: "voice.stt.openrouter", error: fallbackError });
      }
    }

    const openaiKey = await optionalProviderKey("OPENAI");
    if (openaiKey && provider !== "openai" && provider !== "whisper") {
      try {
        return await transcribeOpenAICompatible({
          url: "https://api.openai.com/v1/audio/transcriptions",
          apiKey: openaiKey,
          model: "gpt-transcribe",
          bytes,
          mimeType,
          filename,
          language,
        });
      } catch (fallbackError) {
        logServerError({ label: "voice.stt.openai", error: fallbackError });
      }
    }

    throw error;
  }
}
