"use client";
import { useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Button, Icon } from "@/components/ui";

type Rec = { start: () => void; stop: () => void; lang: string; interimResults: boolean; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };
type RecCtor = new () => Rec;

/** Quick log: one box, a microphone where the browser has speech-to-text, and Go. Go opens the confirm card. */
export function QuickLogBox({ horseId, defaultValue = "", autoFocus = false, placeholder = "Say what happened, like “Dobe 99.8, pulse 38”" }: { horseId?: string | null; defaultValue?: string; autoFocus?: boolean; placeholder?: string }) {
  const router = useRouter();
  const [text, setText] = useState(defaultValue);
  const [listening, setListening] = useState(false);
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
    r.lang = navigator.language || "en-US"; r.interimResults = false;
    r.onresult = (e) => { const t = Array.from(e.results).map((x) => x[0].transcript).join(" ").trim(); if (t) setText((cur) => (cur ? `${cur} ${t}` : t)); };
    r.onend = () => setListening(false); r.onerror = () => setListening(false);
    rec.current = r; setListening(true); r.start();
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
      <p className="text-[14.5px] text-muted">Vitals, shots, farrier, feed, reminders, expenses, bills, share links. You check it before anything is saved.</p>
    </form>
  );
}
