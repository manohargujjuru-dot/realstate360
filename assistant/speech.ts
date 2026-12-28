// Voice input through the browser's built-in Speech Recognition (free, no keys).
// Chrome/Edge/Safari provide it; where it is missing the mic button is hidden.
type SR = {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: any) => void) | null; onerror: ((e: any) => void) | null; onend: (() => void) | null;
};
const Ctor = (): (new () => SR) | null =>
  typeof window === "undefined" ? null : (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null;

export const speechSupported = () => !!Ctor();

export function listen(h: {
  onText: (text: string, final: boolean) => void;
  onEnd: () => void;
  onError: (msg: string) => void;
}): () => void {
  const C = Ctor();
  if (!C) {
    h.onError("Voice input isn't supported in this browser.");
    h.onEnd();
    return () => {};
  }
  const r = new C();
  r.lang = "en-IN";
  r.interimResults = true;
  r.continuous = false;
  r.maxAlternatives = 1;
  r.onresult = (ev) => {
    let text = "", final = false;
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      text += ev.results[i][0].transcript;
      if (ev.results[i].isFinal) final = true;
    }
    h.onText(text.trim(), final);
  };
  r.onerror = (ev) => {
    const code = ev?.error;
    h.onError(
      code === "not-allowed" || code === "service-not-allowed"
        ? "Microphone access is blocked. Allow it in the browser's site settings to use voice."
        : code === "no-speech"
          ? "I didn't hear anything. Try again?"
          : code === "audio-capture"
            ? "No microphone found."
            : code === "network"
              ? "Voice recognition needs a connection in this browser."
              : "Voice input stopped (" + (code || "error") + ").",
    );
  };
  r.onend = () => h.onEnd();
  try {
    r.start();
  } catch {
    h.onEnd();
  }
  return () => {
    try {
      r.abort();
    } catch {
      /* already stopped */
    }
  };
}
