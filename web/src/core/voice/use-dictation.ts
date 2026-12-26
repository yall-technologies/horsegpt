"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { heardText } from "./heard-text";
import { recognitionCtor, type Recognition } from "./recognition";
import { setFieldText } from "./set-field-text";
import { speechLang } from "./speech-lang";
import type { TextField } from "./speakable";

export type MicTrouble = "blocked" | "failed" | null;

// Speak into one text box: start, stop, and what went wrong. Typing while it listens stops it, so nothing typed is lost.
export function useDictation() {
  const [listening, setListening] = useState(false);
  const [trouble, setTrouble] = useState<MicTrouble>(null);
  const rec = useRef<Recognition | null>(null);
  const stop = useCallback(() => {
    if (rec.current) rec.current.onresult = null;
    rec.current?.stop();
    rec.current = null;
    setListening(false);
  }, []);
  useEffect(() => stop, [stop]);

  const start = useCallback((field: TextField) => {
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    const r = new Ctor();
    const before = field.value;
    const typed = (e: Event) => { if (e.isTrusted) stop(); };
    const over = () => { field.removeEventListener("input", typed); if (rec.current === r) { rec.current = null; setListening(false); } };
    r.lang = speechLang();
    r.interimResults = true;
    r.continuous = true;
    r.onresult = (e) => setFieldText(field, heardText(before, e, field.maxLength));
    r.onend = over;
    r.onerror = (e) => { setTrouble(e?.error === "not-allowed" || e?.error === "service-not-allowed" ? "blocked" : e?.error === "no-speech" ? null : "failed"); over(); };
    field.addEventListener("input", typed);
    rec.current = r;
    setTrouble(null);
    setListening(true);
    try { r.start(); } catch { setTrouble("failed"); over(); }
  }, [stop]);
  return { listening, trouble, start, stop };
}
