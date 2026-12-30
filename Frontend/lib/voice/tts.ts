import { backendProviderFetch } from "@/lib/backend/provider-fetch";
import "server-only";

import { resolveProviderApiKey } from "@/features/provider-settings/runtime";
import { getOpenRouterRequestHeaders } from "@/lib/openrouter/client";
import { DomainError } from "@/lib/errors";
import {
  readVoiceRuntimeConfig,
} from "@/lib/voice/config";

const SOFT_WOMAN_INSTRUCTIONS =
  "Speak in a soft, warm, calm woman's voice. Gentle pace, kind tone, like a thoughtful interviewer.";

export type SpokenAudio = {
  bytes: ArrayBuffer;
  contentType: string;
};

async function openaiApiKey() { return resolveProviderApiKey("OPENAI"); }

function audioFromResponse(response: Response, fallbackType: string): Promise<SpokenAudio> {
  return response.arrayBuffer().then((bytes) => ({
    bytes,
    contentType: response.headers.get("content-type") || fallbackType,
  }));
}

async function speakOpenRouter(text: string): Promise<SpokenAudio> {
  const config = readVoiceRuntimeConfig();
  const apiKey = await resolveProviderApiKey("OPENROUTER");
  const gemini = config.ttsModel.startsWith("google/gemini");
  const openaiVoice = config.ttsModel.startsWith("openai/");
  const response = await backendProviderFetch("https://openrouter.ai/api/v1/audio/speech", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...getOpenRouterRequestHeaders(),
    },
    body: JSON.stringify({
      model: config.ttsModel,
      input: text,
      voice: config.ttsVoice,
      response_format: gemini ? "wav" : "mp3",
      ...(config.ttsModel.includes("eleven") ? { speed: 0.92 } : {}),
      ...(gemini || openaiVoice ? { instructions: SOFT_WOMAN_INSTRUCTIONS } : {}),
    }),
  });

  if (!response.ok) {
    throw new DomainError(
      "voice_tts",
      "The question could not be spoken with the chosen voice provider.",
    );
  }

  return audioFromResponse(response, gemini ? "audio/wav" : "audio/mpeg");
}

async function speakElevenLabs(text: string): Promise<SpokenAudio> {
  const config = readVoiceRuntimeConfig();
  const apiKey = await resolveProviderApiKey("ELEVENLABS");
  const voiceId = config.elevenLabsVoiceId;
  const response = await backendProviderFetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
    {
      method: "POST",
      headers: {
        "xi-api-key": apiKey,
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify({
        text,
        model_id: config.ttsModel,
        voice_settings: {
          stability: 0.62,
          similarity_boost: 0.78,
          style: 0.18,
          use_speaker_boost: true,
          speed: 0.94,
        },
      }),
    },
  );

  if (!response.ok) {
    throw new DomainError(
      "voice_tts",
      "The question could not be spoken with ElevenLabs.",
    );
  }

  return audioFromResponse(response, "audio/mpeg");
}

async function speakOpenAI(text: string): Promise<SpokenAudio> {
  const config = readVoiceRuntimeConfig();
  const apiKey = await openaiApiKey();
  const response = await backendProviderFetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: config.ttsModel,
      input: text,
      voice: config.ttsVoice,
      response_format: "mp3",
      speed: 0.92,
      instructions: SOFT_WOMAN_INSTRUCTIONS,
    }),
  });

  if (!response.ok) {
    throw new DomainError(
      "voice_tts",
      "The question could not be spoken with OpenAI.",
    );
  }

  return audioFromResponse(response, "audio/mpeg");
}

export async function synthesizeQuestionSpeech(text: string): Promise<SpokenAudio> {
  const config = readVoiceRuntimeConfig();
  if (config.ttsProvider === "browser") {
    throw new DomainError(
      "voice_browser",
      "This environment uses the browser voice.",
    );
  }


  if (config.ttsProvider === "openrouter") return speakOpenRouter(text);
  if (config.ttsProvider === "elevenlabs") return speakElevenLabs(text);
  return speakOpenAI(text);
}
