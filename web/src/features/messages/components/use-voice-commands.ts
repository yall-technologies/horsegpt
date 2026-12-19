"use client";
import { useEffect, useRef, useState } from "react";
import { readCommand, type VoiceCommand } from "../domain/call";

// Hands-free call controls: say "mute", "unmute" or "end call" (only while the member has turned this on, and only in
// browsers that can listen). Nothing heard is kept.
type Recognition = { continuous: boolean; interimResults: boolean; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; start(): void; stop(): void };
type RecognitionCtor = new () => Recognition;
export function useVoiceCommands(onCommand: (c: VoiceCommand) => void) {
  const [on, setOn] = useState(false);
  const handler = useRef(onCommand);
  useEffect(() => { handler.current = onCommand; }, [onCommand]);
  useEffect(() => {
    if (!on) return;
    const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    const r = new Ctor();
    let live = true;
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e) => {
      const last = e.results[e.results.length - 1];
      const c = readCommand(last?.[0]?.transcript ?? "");
      if (c) handler.current(c);
    };
    r.onend = () => { if (live) r.start(); };
    r.start();
    return () => { live = false; r.stop(); };
  }, [on]);
  return { on, toggle: () => setOn((v) => !v) };
}
