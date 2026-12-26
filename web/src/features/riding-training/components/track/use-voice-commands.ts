"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { recognitionCtor, type Recognition } from "@core/voice/recognition";
import { speechLang } from "@core/voice/speech-lang";
import { useBrowserValue } from "@core/ui/use-browser-value";
import { commandOf, type RideCommand } from "../../domain/ride-voice";

/** Listens for "start ride", "pause", "resume" and "finish ride" until turned off or the ride is finished. */
export function useVoiceCommands(onCommand: (c: RideCommand) => void) {
  const supported = useBrowserValue(() => recognitionCtor() !== null, false);
  const [listening, setListening] = useState(false);
  const [refused, setRefused] = useState(false);
  const rec = useRef<Recognition | null>(null);
  const act = useRef(onCommand);
  useEffect(() => { act.current = onCommand; }, [onCommand]);

  const stop = useCallback(() => {
    const r = rec.current;
    rec.current = null;
    setListening(false);
    r?.stop();
  }, []);
  useEffect(() => stop, [stop]);

  const start = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor || rec.current) return;
    const r = new Ctor();
    r.lang = speechLang(); r.continuous = true; r.interimResults = false;
    r.onresult = (e) => {
      const c = commandOf(e.results[e.results.length - 1]?.[0]?.transcript ?? "");
      if (c) act.current(c);
      if (c === "finish") stop();
    };
    r.onerror = (e) => { if (e?.error === "not-allowed" || e?.error === "service-not-allowed") { setRefused(true); stop(); } };
    // Browsers stop listening after a silence: go again until the rider turns it off.
    r.onend = () => { if (rec.current === r) try { r.start(); } catch { stop(); } };
    rec.current = r;
    setRefused(false);
    try { r.start(); setListening(true); } catch { stop(); }
  }, [stop]);

  return { supported, listening, refused, start, stop };
}
