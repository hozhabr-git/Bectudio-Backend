import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ key: vi.fn(), config: vi.fn(), fetch: vi.fn() }));
vi.mock("@/features/provider-settings/runtime", () => ({ resolveProviderApiKey: mocks.key }));
vi.mock("@/lib/voice/config", () => ({ readVoiceRuntimeConfig: mocks.config }));
vi.mock("@/lib/openrouter/client", () => ({ getOpenRouterRequestHeaders: () => ({}) }));
vi.mock("@/lib/logging/server", () => ({ logServerError: vi.fn() }));

import { DomainError } from "@/lib/errors";
import { synthesizeQuestionSpeech } from "@/lib/voice/tts";
import { transcribeAnswerSpeech } from "@/lib/voice/stt";

const input = { bytes: Buffer.from("audio fixture"), mimeType: "audio/webm", filename: "answer.webm", language: "fa" };
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", mocks.fetch);
  vi.stubEnv("OPENAI_API_KEY", "platform-key-must-not-be-used");
  vi.stubEnv("OPENROUTER_API_KEY", "platform-key-must-not-be-used");
  mocks.config.mockReturnValue({ sttProvider: "openrouter", sttModel: "openai/whisper-1", ttsProvider: "openai", ttsModel: "tts-1", ttsVoice: "alloy" });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("does not send speech requests when brand keys are missing, including transcription fallbacks", async () => {
  mocks.key.mockRejectedValue(new DomainError("provider_config", "Brand key missing"));
  await expect(synthesizeQuestionSpeech("Question")).rejects.toThrow("Brand key missing");
  await expect(transcribeAnswerSpeech(input)).rejects.toThrow("Brand key missing");
  expect(mocks.fetch).not.toHaveBeenCalled();
});

it("sends the resolved brand credential for speech and transcription", async () => {
  mocks.key.mockImplementation(async provider => `${provider}-brand-key`);
  mocks.fetch.mockResolvedValueOnce(new Response("audio", { headers: { "content-type": "audio/mpeg" } }));
  await synthesizeQuestionSpeech("Question");
  expect(mocks.fetch.mock.calls[0][1].headers.Authorization).toBe("Bearer OPENAI-brand-key");
  mocks.fetch.mockResolvedValueOnce(Response.json({ text: "answer" }));
  await expect(transcribeAnswerSpeech(input)).resolves.toEqual({ text: "answer" });
  expect(mocks.fetch.mock.calls[1][1].headers.Authorization).toBe("Bearer OPENROUTER-brand-key");
});

it("fails closed when none of the Whisper fallback providers has a brand key", async () => {
  mocks.config.mockReturnValue({ sttProvider: "whisper", sttModel: "whisper-1" });
  mocks.key.mockRejectedValue(new DomainError("provider_config", "Brand key missing"));
  await expect(transcribeAnswerSpeech(input)).rejects.toMatchObject({ code: "provider_config" });
  expect(mocks.fetch).not.toHaveBeenCalled();
});
