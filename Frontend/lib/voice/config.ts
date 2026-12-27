import "server-only";

import { readTrimmedRuntimeEnv } from "@/lib/env/runtime";
import { DomainError } from "@/lib/errors";

export type VoiceTtsProvider = "openrouter" | "elevenlabs" | "openai" | "browser";
export type VoiceSttProvider =
  | "openrouter"
  | "whisper"
  | "openai"
  | "elevenlabs"
  | "groq"
  | "browser";

export type VoiceRuntimeConfig = {
  ttsProvider: VoiceTtsProvider;
  sttProvider: VoiceSttProvider;
  ttsModel: string;
  ttsVoice: string;
  sttModel: string;
  elevenLabsVoiceId: string;
};

const TTS_PROVIDERS: VoiceTtsProvider[] = [
  "openrouter",
  "elevenlabs",
  "openai",
  "browser",
];
const STT_PROVIDERS: VoiceSttProvider[] = [
  "openrouter",
  "whisper",
  "openai",
  "elevenlabs",
  "groq",
  "browser",
];

const DEFAULT_OPENROUTER_TTS_MODEL = "elevenlabs/eleven-flash-v2.5";
const DEFAULT_OPENROUTER_TTS_VOICE = "sarah";
const DEFAULT_OPENROUTER_STT_MODEL = "openai/gpt-transcribe";
const DEFAULT_OPENAI_TTS_MODEL = "gpt-4o-mini-tts";
const DEFAULT_OPENAI_TTS_VOICE = "nova";
const DEFAULT_OPENAI_STT_MODEL = "gpt-transcribe";
const DEFAULT_WHISPER_STT_MODEL = "whisper-1";
const DEFAULT_ELEVENLABS_TTS_MODEL = "eleven_multilingual_v2";
const DEFAULT_ELEVENLABS_STT_MODEL = "scribe_v2";
// Talia — Warm Soft Guide. Soft female Infinity voice.
const DEFAULT_ELEVENLABS_VOICE_ID = "OZ0L6eISlOejga3XjDFt";
const DEFAULT_GROQ_STT_MODEL = "whisper-large-v3";

function firstEnv(...names: string[]) {
  for (const name of names) {
    const value = readTrimmedRuntimeEnv(name);
    if (value) return value;
  }
  return "";
}

function normalizeProvider(value: string) {
  return value.trim().toLowerCase().replace(/[\s_]+/g, "-");
}

function aliasProvider(value: string) {
  const normalized = normalizeProvider(value);
  if (
    normalized === "whispy" ||
    normalized === "whisper" ||
    normalized === "openai-whisper"
  ) {
    return "whisper";
  }
  if (normalized === "eleven-labs" || normalized === "11labs") {
    return "elevenlabs";
  }
  if (normalized === "open-router" || normalized === "router") {
    return "openrouter";
  }
  if (normalized === "web-speech" || normalized === "webspeech") {
    return "browser";
  }
  return normalized;
}

function hasKey(name: string) {
  return Boolean(readTrimmedRuntimeEnv(name));
}

function detectTtsProvider(): VoiceTtsProvider {
  if (hasKey("OPENROUTER_API_KEY")) return "openrouter";
  if (hasKey("ELEVENLABS_API_KEY")) return "elevenlabs";
  if (hasKey("OPENAI_API_KEY")) return "openai";
  return "browser";
}

function detectSttProvider(): VoiceSttProvider {
  if (hasKey("OPENROUTER_API_KEY")) return "openrouter";
  if (hasKey("OPENAI_API_KEY")) return "whisper";
  if (hasKey("GROQ_API_KEY")) return "groq";
  if (hasKey("ELEVENLABS_API_KEY")) return "elevenlabs";
  return "browser";
}

function readChosenProvider() {
  return aliasProvider(firstEnv("VOICE_PROVIDER"));
}

export function readVoiceTtsProvider(): VoiceTtsProvider {
  const explicit = aliasProvider(
    firstEnv("VOICE_TTS_PROVIDER") ||
      (readChosenProvider() === "whisper" ? "" : readChosenProvider()),
  );
  if (!explicit) return detectTtsProvider();
  if ((TTS_PROVIDERS as string[]).includes(explicit)) {
    return explicit as VoiceTtsProvider;
  }
  throw new DomainError(
    "voice_config",
    `VOICE_TTS_PROVIDER must be one of: ${TTS_PROVIDERS.join(", ")}.`,
  );
}

export function readVoiceSttProvider(): VoiceSttProvider {
  const explicit = aliasProvider(
    firstEnv("VOICE_STT_PROVIDER") || readChosenProvider(),
  );
  if (!explicit) return detectSttProvider();
  if ((STT_PROVIDERS as string[]).includes(explicit)) {
    return explicit as VoiceSttProvider;
  }
  throw new DomainError(
    "voice_config",
    `VOICE_STT_PROVIDER must be one of: ${STT_PROVIDERS.join(", ")}.`,
  );
}

function defaultTtsModel(provider: VoiceTtsProvider) {
  if (provider === "openrouter") {
    return firstEnv("VOICE_TTS_MODEL", "OPENROUTER_TTS_MODEL") ||
      DEFAULT_OPENROUTER_TTS_MODEL;
  }
  if (provider === "elevenlabs") {
    return firstEnv("VOICE_TTS_MODEL", "ELEVENLABS_TTS_MODEL") ||
      DEFAULT_ELEVENLABS_TTS_MODEL;
  }
  if (provider === "openai") {
    return firstEnv("VOICE_TTS_MODEL", "OPENAI_TTS_MODEL") ||
      DEFAULT_OPENAI_TTS_MODEL;
  }
  return "browser";
}

function defaultTtsVoice(provider: VoiceTtsProvider) {
  const override = firstEnv("VOICE_TTS_VOICE");
  if (override) return override;
  if (provider === "openrouter") {
    return firstEnv("OPENROUTER_TTS_VOICE") || DEFAULT_OPENROUTER_TTS_VOICE;
  }
  if (provider === "openai") {
    return firstEnv("OPENAI_TTS_VOICE") || DEFAULT_OPENAI_TTS_VOICE;
  }
  if (provider === "elevenlabs") {
    return firstEnv("ELEVENLABS_VOICE_ID") || DEFAULT_ELEVENLABS_VOICE_ID;
  }
  return "female";
}

function defaultSttModel(provider: VoiceSttProvider) {
  const override = firstEnv("VOICE_STT_MODEL");
  if (override) return override;
  if (provider === "openrouter") {
    return firstEnv("OPENROUTER_STT_MODEL") || DEFAULT_OPENROUTER_STT_MODEL;
  }
  if (provider === "whisper") {
    return firstEnv("WHISPER_STT_MODEL", "OPENAI_STT_MODEL") ||
      DEFAULT_WHISPER_STT_MODEL;
  }
  if (provider === "openai") {
    return firstEnv("OPENAI_STT_MODEL") || DEFAULT_OPENAI_STT_MODEL;
  }
  if (provider === "elevenlabs") {
    return firstEnv("ELEVENLABS_STT_MODEL") || DEFAULT_ELEVENLABS_STT_MODEL;
  }
  if (provider === "groq") {
    return firstEnv("GROQ_STT_MODEL") || DEFAULT_GROQ_STT_MODEL;
  }
  return "browser";
}

export function readVoiceRuntimeConfig(): VoiceRuntimeConfig {
  const ttsProvider = readVoiceTtsProvider();
  const sttProvider = readVoiceSttProvider();
  return {
    ttsProvider,
    sttProvider,
    ttsModel: defaultTtsModel(ttsProvider),
    ttsVoice: defaultTtsVoice(ttsProvider),
    sttModel: defaultSttModel(sttProvider),
    elevenLabsVoiceId:
      firstEnv("ELEVENLABS_VOICE_ID", "VOICE_TTS_VOICE") ||
      DEFAULT_ELEVENLABS_VOICE_ID,
  };
}

export function voiceProviderStatus() {
  const config = readVoiceRuntimeConfig();
  return {
    ttsProvider: config.ttsProvider,
    sttProvider: config.sttProvider,
    ttsReady: isTtsProviderReady(config.ttsProvider),
    sttReady: isSttProviderReady(config.sttProvider),
  };
}

export function isTtsProviderReady(provider: VoiceTtsProvider) {
  if (provider === "browser") return true;
  if (provider === "openrouter") return hasKey("OPENROUTER_API_KEY");
  if (provider === "elevenlabs") return hasKey("ELEVENLABS_API_KEY");
  return hasKey("OPENAI_API_KEY");
}

export function isSttProviderReady(provider: VoiceSttProvider) {
  if (provider === "browser") return true;
  if (provider === "openrouter") return hasKey("OPENROUTER_API_KEY");
  if (provider === "elevenlabs") return hasKey("ELEVENLABS_API_KEY");
  if (provider === "groq") return hasKey("GROQ_API_KEY");
  if (provider === "openai" || provider === "whisper") {
    return (
      hasKey("OPENAI_API_KEY") ||
      hasKey("OPENROUTER_API_KEY") ||
      hasKey("GROQ_API_KEY")
    );
  }
  return false;
}

export function requireProviderKey(name: string, label: string) {
  const value = readTrimmedRuntimeEnv(name);
  if (!value) {
    throw new DomainError("voice_config", `${label} must be set.`);
  }
  return value;
}
