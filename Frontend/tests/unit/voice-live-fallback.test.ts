import { afterEach, describe, expect, it, vi } from "vitest";
import { startListening } from "@/features/questionnaire/voice/client";

const trackStop = vi.fn();
class Recorder {
  static isTypeSupported() { return true; }
  mimeType = "audio/webm";
  state = "inactive";
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  start() { this.state = "recording"; this.ondataavailable?.({ data: new Blob(["container-header-and-audio"]) }); }
  stop() { this.state = "inactive"; this.onstop?.(); }
  pause() { this.state = "paused"; }
  resume() { this.state = "recording"; }
  requestData() { this.ondataavailable?.({ data: new Blob(["more-audio"]) }); }
}
function setup() {
  vi.useFakeTimers();
  vi.stubGlobal("MediaRecorder", Recorder);
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop: trackStop }] }) } });
  vi.stubGlobal("SpeechRecognition", undefined);
  vi.stubGlobal("webkitSpeechRecognition", undefined);
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ text: "متن فارسی" }), { status: 200 }));
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe("live server speech fallback", () => {
  it("updates text before stop without browser recognition", async () => {
    const fetcher = setup();
    const onPartial = vi.fn();
    const handle = await startListening({ preferBrowser: false, onPartial });
    await vi.advanceTimersByTimeAsync(8000);
    expect(onPartial).toHaveBeenCalledWith("متن فارسی");
    expect(fetcher).toHaveBeenCalledTimes(1);
    handle.cancel?.();
    await vi.advanceTimersByTimeAsync(16000);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(trackStop).toHaveBeenCalled();
  });
  it("preserves interim text when final transcription fails", async () => {
    const fetcher = setup();
    const onError = vi.fn();
    const handle = await startListening({ preferBrowser: false, onPartial: vi.fn(), onError });
    await vi.advanceTimersByTimeAsync(8000);
    fetcher.mockResolvedValueOnce(new Response(JSON.stringify({ message: "provider unavailable" }), { status: 502 }));
    expect(await handle.stop()).toBe("متن فارسی");
    expect(onError).toHaveBeenCalled();
    expect(trackStop).toHaveBeenCalled();
  });
  it("reports a failed preview instead of silently appearing to listen", async () => {
    const fetcher = setup();
    fetcher.mockResolvedValue(new Response(JSON.stringify({ message: "provider unavailable" }), { status: 502 }));
    const onError = vi.fn();
    const handle = await startListening({ preferBrowser: false, onPartial: vi.fn(), onError });
    await vi.advanceTimersByTimeAsync(8000);
    expect(onError).toHaveBeenCalledWith("provider unavailable");
    handle.cancel?.();
  });
});
