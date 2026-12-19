"use client";
import { useState } from "react";

type Recognition = { lang: string; interimResults: boolean; start: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: (() => void) | null };
type RecognitionCtor = new () => Recognition;

// The phone's own speech recognition for a search box. Typing always works when the phone can't listen.
export function useListen(lang = "en-US") {
  const [error, setError] = useState<string | null>(null);
  const listen = (onText: (t: string) => void) => {
    const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) { setError("This phone can't listen here. Type it instead."); return; }
    setError(null);
    const r = new Ctor();
    r.lang = lang;
    r.interimResults = false;
    r.onresult = (e) => onText(e.results[0]?.[0]?.transcript ?? "");
    r.onerror = () => setError("Didn't hear you. Try again.");
    r.start();
  };
  return { listen, error };
}
