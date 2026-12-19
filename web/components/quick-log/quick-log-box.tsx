"use client";
import { useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Button, Icon } from "@core/ui";

import { need } from "@core/data/need";
type Rec = { start: () => void; stop: () => void; lang: string; interimResults: boolean; continuous: boolean; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: ((e?: { error?: string }) => void) | null };
type RecCtor = new () => Rec;

/** Quick log: one box, a microphone where the browser has speech-to-text, and Go. Go opens the confirm card. */
export function QuickLogBox({ horseId, defaultValue = "", autoFocus = false, placeholder = "Say what happened, like “Dobe 99.8, pulse 38”" }: { horseId?: string | null; defaultValue?: string; autoFocus?: boolean; placeholder?: string }) {
  const router = useRouter();
  const [text, setText] = useState(defaultValue);
  const [listening, setListening] = useState(false);
  const [micNote, setMicNote] = useState("");
  const canTalk = useSyncExternalStore(() => () => {}, () => { const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor }; return Boolean(w.SpeechRecognition ?? w.webkitSpeechRecognition); }, () => false);
  const rec = useRef<Rec | null>(null);
  const go = (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = text.trim();
    if (!q) return;
    router.push(`/log?q=${encodeURIComponent(q)}${horseId ? `&horse=${horseId}` : ""}`);
  };
  const talk = () => {
    if (listening) { rec.current?.stop(); return; }
    const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
    const C = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!C) return;
    const r = new C();
    // 1.15 / 1.17: keep listening through pauses (continuous) and show the words as they come, so it's clear the mic is on
    // and nothing is lost when it stops. Words already in the box stay in front.
    const before = text.trim();
    r.lang = navigator.language || "en-US"; r.interimResults = true; r.continuous = true;
    r.onresult = (e) => { const t = Array.from(e.results).map((x) => need(x[0], "x[0]").transcript).join(" ").replace(/\s+/g, " ").trim(); setText(before ? `${before} ${t}` : t); };
    r.onend = () => { setListening(false); setMicNote((n) => n || "The mic stopped. Tap it to keep talking, or tap Go."); };
    r.onerror = (e) => { setListening(false); setMicNote(e?.error === "not-allowed" ? "The mic is blocked. Allow the microphone for this site in your phone's settings." : "The mic stopped. Tap it to try again."); };
    rec.current = r; setMicNote(""); setListening(true);
    try { r.start(); } catch { setListening(false); setMicNote("The mic didn't start. Tap it to try again."); }
  };
  return (
    <form onSubmit={go} role="search" aria-label="Quick log" className="grid grid-cols-[minmax(0,1fr)] gap-2 rounded-[16px] border border-line bg-card p-3 md:p-4">
      <label htmlFor="quick-log-input" className="text-[15px] font-semibold">Quick log</label>
      <div className="flex gap-2">
        <input id="quick-log-input" name="q" value={text} onChange={(e) => setText(e.target.value)} autoFocus={autoFocus} autoComplete="off" enterKeyHint="go" placeholder={placeholder}
          className="min-h-14 min-w-0 flex-1 rounded-[12px] border-[1.5px] border-line bg-card px-4 text-[17px] md:min-h-12 md:text-base" />
        {canTalk && <Button size="icon" variant={listening ? "primary" : "secondary"} icon="mic" onClick={talk} aria-label={listening ? "Stop listening" : "Say it instead"} aria-pressed={listening} className="!h-14 !w-14 md:!h-12 md:!w-12" />}
        <Button type="submit" variant="primary" disabled={!text.trim()}>Go<Icon name="check" size={18} className="hidden" /></Button>
      </div>
      {listening ? (
        <p role="status" className="flex items-center gap-2 text-[15px] font-semibold text-teal">
          <span aria-hidden className="inline-block h-3 w-3 animate-pulse rounded-full bg-error" />Listening. Talk now, then tap the mic to stop.
        </p>
      ) : micNote ? <p role="status" className="text-[15px] text-muted">{micNote}</p> : null}
      <p className="text-[14.5px] text-muted">Vitals, shots, farrier, feed, reminders, expenses, bills, share links. You check it before anything is saved.</p>
    </form>
  );
}
