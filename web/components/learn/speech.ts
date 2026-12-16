"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { speechChunks } from "@/lib/learn-core";

// The browser's own read-aloud voice (free, works offline on most phones). No paid text-to-speech.
const subscribe = () => () => {};
export function useSpeechSupported() {
  return useSyncExternalStore(subscribe, () => typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window, () => false);
}

export type SpeechState = "idle" | "speaking" | "paused";

export function useSpeech() {
  const supported = useSpeechSupported();
  const [state, setState] = useState<SpeechState>("idle");
  const run = useRef(0);

  const stop = useCallback(() => {
    run.current++;
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    setState("idle");
  }, []);

  const speak = useCallback((text: string, onDone?: () => void) => {
    if (!supported) return;
    const synth = window.speechSynthesis;
    synth.cancel();
    const id = ++run.current;
    const chunks = speechChunks(text);
    if (!chunks.length) return;
    const voice = synth.getVoices().find((v) => v.lang?.toLowerCase().startsWith("en") && v.localService) ?? null;
    let i = 0;
    const next = () => {
      if (id !== run.current) return;
      if (i >= chunks.length) { setState("idle"); onDone?.(); return; }
      const u = new SpeechSynthesisUtterance(chunks[i++]);
      u.lang = voice?.lang ?? "en-US";
      if (voice) u.voice = voice;
      u.rate = 0.95;
      u.onend = next;
      u.onerror = () => { if (id === run.current) setState("idle"); };
      synth.speak(u);
    };
    setState("speaking");
    next();
  }, [supported]);

  const pause = useCallback(() => { window.speechSynthesis.pause(); setState("paused"); }, []);
  const resume = useCallback(() => { window.speechSynthesis.resume(); setState("speaking"); }, []);

  useEffect(() => () => { run.current++; if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel(); }, []);
  return { supported, state, speak, pause, resume, stop };
}
