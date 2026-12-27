import { afterEach, describe, expect, it } from "vitest";

import {
  readVoiceRuntimeConfig,
  readVoiceSttProvider,
  readVoiceTtsProvider,
} from "@/lib/voice/config";

const KEYS = [
  "VOICE_PROVIDER",
  "VOICE_TTS_PROVIDER",
  "VOICE_STT_PROVIDER",
  "VOICE_TTS_MODEL",
  "VOICE_TTS_VOICE",
  "VOICE_STT_MODEL",
  "OPENROUTER_API_KEY",
  "OPENROUTER_TTS_MODEL",
  "OPENROUTER_TTS_VOICE",
  "OPENROUTER_STT_MODEL",
  "ELEVENLABS_API_KEY",
  "ELEVENLABS_VOICE_ID",
  "OPENAI_API_KEY",
  "GROQ_API_KEY",
] as const;

describe("voice env config", () => {
  const snapshot = Object.fromEntries(
    KEYS.map((key) => [key, process.env[key]]),
  ) as Record<(typeof KEYS)[number], string | undefined>;

  afterEach(() => {
    for (const key of KEYS) restoreEnv(key, snapshot[key]);
  });

  it("reads the chosen TTS and STT providers from env", () => {
    process.env.VOICE_TTS_PROVIDER = "elevenlabs";
    process.env.VOICE_STT_PROVIDER = "whisper";
    process.env.ELEVENLABS_API_KEY = "el-test";
    process.env.OPENAI_API_KEY = "oa-test";

    expect(readVoiceTtsProvider()).toBe("elevenlabs");
    expect(readVoiceSttProvider()).toBe("whisper");
  });

  it("accepts whispy as an alias for Whisper speech-to-text", () => {
    process.env.VOICE_PROVIDER = "whispy";
    process.env.OPENAI_API_KEY = "oa-test";

    expect(readVoiceSttProvider()).toBe("whisper");
  });

  it("defaults to a soft female OpenRouter voice when OpenRouter is configured", () => {
    delete process.env.VOICE_PROVIDER;
    delete process.env.VOICE_TTS_PROVIDER;
    delete process.env.VOICE_STT_PROVIDER;
    delete process.env.VOICE_TTS_MODEL;
    delete process.env.VOICE_TTS_VOICE;
    delete process.env.OPENROUTER_TTS_MODEL;
    delete process.env.OPENROUTER_TTS_VOICE;
    process.env.OPENROUTER_API_KEY = "or-test";

    const config = readVoiceRuntimeConfig();
    expect(config.ttsProvider).toBe("openrouter");
    expect(config.sttProvider).toBe("openrouter");
    expect(config.ttsVoice).toBe("sarah");
    expect(config.ttsModel).toBe("elevenlabs/eleven-flash-v2.5");
    expect(config.sttModel).toBe("openai/gpt-transcribe");
  });
});

function restoreEnv(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}
