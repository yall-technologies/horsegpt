"use client";
import { useEffect, useEffectEvent, useState } from "react";
import { useBrowserValue } from "@core/ui/use-browser-value";
import { saidGo } from "../../domain/capture";

type Heard = { results: ArrayLike<ArrayLike<{ transcript: string }>> };
type Listener = { continuous: boolean; interimResults: boolean; lang: string; start: () => void; abort: () => void; onresult: ((e: Heard) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null };
type Speech = { SpeechRecognition?: new () => Listener; webkitSpeechRecognition?: new () => Listener };
const speech = () => { const w = window as unknown as Speech; return w.SpeechRecognition ?? w.webkitSpeechRecognition; };

/** Listens for "go" while turned on. `can` is false on browsers that can't turn speech into words. */
export function useVoiceGo(on: boolean, go: () => void, stopped: () => void) {
  const can = useBrowserValue(() => Boolean(speech()), false);
  const [problem, setProblem] = useState<string | null>(null);
  const heard = useEffectEvent(go);
  const gaveUp = useEffectEvent((words: string) => { setProblem(words); stopped(); });

  useEffect(() => {
    const Kind = on ? speech() : undefined;
    if (!Kind) return;
    let over = false;
    const listener = new Kind();
    listener.continuous = true;
    listener.interimResults = true;
    listener.lang = "en-US";
    listener.onresult = (e) => {
      const last = e.results[e.results.length - 1]?.[0]?.transcript ?? "";
      if (!over && saidGo(last)) { over = true; listener.abort(); heard(); }
    };
    listener.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      over = true;
      gaveUp("Starting by voice didn't work here. Use the button.");
    };
    // Browsers stop listening after a while: start again until "go" is heard.
    listener.onend = () => { if (!over) try { listener.start(); } catch { gaveUp("Starting by voice stopped. Use the button."); } };
    try { listener.start(); } catch { queueMicrotask(() => gaveUp("Starting by voice didn't work here. Use the button.")); }
    return () => { over = true; listener.abort(); };
  }, [on]);

  return { can, problem, clearProblem: () => setProblem(null) };
}
