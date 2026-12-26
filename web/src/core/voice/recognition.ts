// The browser's own speech to text (Chrome, Edge, Safari). One place for its shape and how to find it.
export type Heard = { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> };
export type Recognition = {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: Heard) => void) | null; onend: (() => void) | null; onerror: ((e?: { error?: string }) => void) | null;
  start: () => void; stop: () => void;
};

// Null when this browser can't listen. Screens hide their microphone then.
export function recognitionCtor(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}
