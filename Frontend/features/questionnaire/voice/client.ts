import { LOCALE_COOKIE, localeSpeechTag, parseLocale } from "@/lib/i18n/config";
import { readBrowserCookie } from "@/helpers/session";

function platformSpeechLang() {
  return localeSpeechTag(parseLocale(readBrowserCookie(LOCALE_COOKIE)));
}

export type VoiceProviderStatus = {
  ttsProvider: string;
  sttProvider: string;
  ttsReady: boolean;
  sttReady: boolean;
};

export type SpeakHandle = {
  pause: () => void;
  resume: () => void;
  stop: () => void;
  finished: Promise<void>;
};

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
};

function speechRecognitionCtor() {
  if (typeof window === "undefined") return null;
  const speechWindow = window as Window & {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition ?? null;
}

function pickFemaleVoice() {
  const voices = window.speechSynthesis?.getVoices() ?? [];
  const lang = platformSpeechLang().slice(0, 2).toLowerCase();
  const ranked = voices.filter((voice) =>
    /female|woman|samantha|karen|moira|tessa|fiona|victoria|zira|susan|linda|hazel|salli|joanna|ivy|kendra|kimberly|amy|emma|nicole|raveena/i.test(
      `${voice.name} ${voice.voiceURI}`,
    ),
  );
  return (
    ranked.find((voice) => voice.lang.toLowerCase().startsWith(lang)) ??
    voices.find((voice) => voice.lang.toLowerCase().startsWith(lang)) ??
    ranked.find((voice) => voice.lang.toLowerCase().startsWith("en")) ??
    ranked[0] ??
    voices[0] ??
    null
  );
}

export async function readVoiceStatus(): Promise<VoiceProviderStatus> {
  const response = await fetch("/api/voice/status", { cache: "no-store" });
  if (!response.ok) {
    return {
      ttsProvider: "browser",
      sttProvider: "browser",
      ttsReady: true,
      sttReady: Boolean(speechRecognitionCtor()),
    };
  }
  return (await response.json()) as VoiceProviderStatus;
}

function speakInBrowser(text: string): SpeakHandle {
  let stopped = false;
  const finished = new Promise<void>((resolve) => {
    if (typeof window === "undefined" || !window.speechSynthesis) {
      resolve();
      return;
    }

    const speakNow = () => {
      if (stopped) {
        resolve();
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = platformSpeechLang();
      const voice = pickFemaleVoice();
      if (voice) utterance.voice = voice;
      utterance.rate = 0.92;
      utterance.pitch = 1.08;
      utterance.volume = 0.92;
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
      window.speechSynthesis.speak(utterance);
    };

    const voices = window.speechSynthesis.getVoices();
    if (voices.length === 0) {
      window.speechSynthesis.onvoiceschanged = () => {
        window.speechSynthesis.onvoiceschanged = null;
        speakNow();
      };
      window.setTimeout(speakNow, 250);
      return;
    }
    speakNow();
  });

  return {
    pause: () => window.speechSynthesis?.pause(),
    resume: () => window.speechSynthesis?.resume(),
    stop: () => {
      stopped = true;
      window.speechSynthesis?.cancel();
    },
    finished,
  };
}

export async function speakQuestion(text: string): Promise<SpeakHandle> {
  try {
    const response = await fetch("/api/voice/speak", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });

    if (response.status === 409) {
      return speakInBrowser(text);
    }
    if (!response.ok) {
      return speakInBrowser(text);
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.volume = 0.9;

    const finished = new Promise<void>((resolve) => {
      audio.onended = () => {
        URL.revokeObjectURL(url);
        resolve();
      };
      audio.onerror = () => {
        URL.revokeObjectURL(url);
        resolve();
      };
    });

    try {
      await audio.play();
    } catch {
      URL.revokeObjectURL(url);
      return speakInBrowser(text);
    }

    return {
      pause: () => audio.pause(),
      resume: () => {
        void audio.play();
      },
      stop: () => {
        audio.pause();
        audio.src = "";
        URL.revokeObjectURL(url);
      },
      finished,
    };
  } catch {
    return speakInBrowser(text);
  }
}

export type ListenHandle = {
  pause: () => void;
  resume: () => void;
  stop: () => Promise<string>;
};

function recorderMimeType() {
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg",
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

async function transcribeBlob(blob: Blob) {
  const form = new FormData();
  const extension = blob.type.includes("mp4")
    ? "m4a"
    : blob.type.includes("ogg")
      ? "ogg"
      : "webm";
  form.set("file", blob, `answer.${extension}`);
  form.set(
    "language",
    parseLocale(readBrowserCookie(LOCALE_COOKIE)) === "fa" ? "fa" : "en",
  );
  const response = await fetch("/api/voice/transcribe", {
    method: "POST",
    body: form,
  });
  if (response.status === 409) return "";
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as
      | { message?: string }
      | null;
    throw new Error(payload?.message || "The spoken answer could not be transcribed.");
  }
  const payload = (await response.json()) as { text?: string };
  return payload.text?.trim() ?? "";
}

function listenInBrowser(onPartial?: (text: string) => void): ListenHandle {
  const Ctor = speechRecognitionCtor();
  if (!Ctor) {
    throw new Error("Voice input is not available in this browser. Type the answer instead.");
  }

  const recognition = new Ctor();
  recognition.lang = platformSpeechLang();
  recognition.continuous = true;
  recognition.interimResults = true;

  let finalText = "";
  let latestText = "";
  let paused = false;
  recognition.onresult = (event) => {
    let interim = "";
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      const result = event.results[index];
      const piece = result[0]?.transcript ?? "";
      if (result.isFinal) finalText = `${finalText} ${piece}`.trim();
      else interim += piece;
    }
    latestText = `${finalText} ${interim}`.trim();
    onPartial?.(latestText);
  };

  recognition.start();

  return {
    pause: () => {
      paused = true;
      recognition.stop();
    },
    resume: () => {
      if (!paused) return;
      paused = false;
      recognition.start();
    },
    stop: async () => {
      recognition.stop();
      return finalText.trim() || latestText.trim();
    },
  };
}

export async function startListening({
  preferBrowser,
  onPartial,
}: {
  preferBrowser: boolean;
  onPartial?: (text: string) => void;
}): Promise<ListenHandle> {
  if (preferBrowser || typeof MediaRecorder === "undefined") {
    return listenInBrowser(onPartial);
  }

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mimeType = recorderMimeType();
  const recorder = mimeType
    ? new MediaRecorder(stream, { mimeType })
    : new MediaRecorder(stream);
  const chunks: BlobPart[] = [];
  let liveBrowserText = "";
  let liveBrowserHandle: ListenHandle | null = null;

  if (onPartial && canUseBrowserSpeech()) {
    try {
      liveBrowserHandle = listenInBrowser((text) => {
        liveBrowserText = text;
        onPartial(text);
      });
    } catch {
      // The full recording still works when live browser recognition is
      // unavailable or the browser refuses a second microphone consumer.
    }
  }

  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };
  recorder.start(250);

  const stopTracks = () => {
    stream.getTracks().forEach((track) => track.stop());
  };

  return {
    pause: () => {
      if (recorder.state === "recording") recorder.pause();
      liveBrowserHandle?.pause();
    },
    resume: () => {
      if (recorder.state === "paused") recorder.resume();
      liveBrowserHandle?.resume();
    },
    stop: async () => {
      const browserText = liveBrowserHandle
        ? await liveBrowserHandle.stop()
        : liveBrowserText;
      const blob = await new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: recorder.mimeType || "audio/webm" }));
        };
        if (recorder.state !== "inactive") {
          if (recorder.state === "recording") recorder.requestData();
          recorder.stop();
        } else resolve(new Blob(chunks, { type: recorder.mimeType || "audio/webm" }));
      });
      stopTracks();
      if (blob.size === 0) return browserText;
      const transcribed = await transcribeBlob(blob);
      return transcribed || browserText;
    },
  };
}

export function canUseBrowserSpeech() {
  return Boolean(speechRecognitionCtor());
}
