"use client";
import { useId, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@core/ui/button";
import { parseSpokenRun, readBack, type SpokenRun } from "../domain/spoken-run";
import { FIELD } from "../config/limits";

// W13 (RS-12): say the run (or type it in words), see and hear it read back, fix anything, then Save. The phone's own
// speech tools do the listening and the reading; nothing is sent until Save. Who sees it starts at the Admin default.
type Rec = { start: () => void; stop: () => void; lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: ((e?: { error?: string }) => void) | null };
type RecCtor = new () => Rec;
const recCtor = () => { const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor }; return w.SpeechRecognition ?? w.webkitSpeechRecognition; };
const noop = () => () => {};
const WHO = [["public", "Public"], ["members", "Members"], ["team", "My team"], ["owner", "Only me"]] as const;
const EMPTY: SpokenRun = { horse: "", time: "", event: "", place: "", division: "", money: "" };

export function SayRunFields({ audience, today }: { audience: string; today: string }) {
  const id = useId();
  const canTalk = useSyncExternalStore(noop, () => Boolean(recCtor()), () => false);
  const [said, setSaid] = useState("");
  const [run, setRun] = useState<SpokenRun>(EMPTY);
  const [heard, setHeard] = useState("");
  const [listening, setListening] = useState(false);
  const rec = useRef<Rec | null>(null);
  const speak = (t: string) => { if ("speechSynthesis" in window) window.speechSynthesis.speak(new SpeechSynthesisUtterance(t)); };
  const fill = (words: string, aloud: boolean) => {
    const r = parseSpokenRun(words);
    setRun(r);
    const back = readBack(r);
    setHeard(back);
    if (aloud) speak(back);
  };
  const talk = () => {
    if (listening) { rec.current?.stop(); return; }
    const C = recCtor();
    if (!C) return;
    const r = new C();
    let last = "";
    r.lang = navigator.language || "en-US"; r.interimResults = true; r.continuous = false;
    r.onresult = (e) => { last = Array.from(e.results).map((x) => x[0]?.transcript ?? "").join(" ").trim(); setSaid(last); };
    r.onend = () => { setListening(false); if (last) fill(last, true); };
    r.onerror = (e) => { setListening(false); setHeard(e?.error === "not-allowed" ? "The mic is blocked. Allow the microphone for this site in your phone's settings." : "The mic stopped. Tap it to try again."); };
    rec.current = r; setListening(true);
    try { r.start(); } catch { setListening(false); setHeard("The mic didn't start. Tap it to try again."); }
  };
  const field = (k: keyof SpokenRun, label: string, max: number, mode?: "decimal" | "numeric") => (
    <label className="field" htmlFor={`${id}-${k}`}>{label}
      <input id={`${id}-${k}`} name={k} value={run[k]} maxLength={max} inputMode={mode} required={k === "horse"} className="input"
        onChange={(e) => setRun({ ...run, [k]: e.target.value })} /></label>
  );
  return (
    <div className="grid gap-3">
      <div className="grid gap-2">
        <label htmlFor={`${id}-said`} className="font-semibold">What happened</label>
        <div className="flex gap-2">
          <input id={`${id}-said`} value={said} onChange={(e) => setSaid(e.target.value)} maxLength={FIELD.note} autoComplete="off"
            placeholder="Like: Dash, 15.2 at the Friday jackpot, 3rd in the 2D" className="input min-w-0 flex-1" />
          {canTalk ? <Button icon="mic" variant={listening ? "primary" : "secondary"} onClick={talk} aria-pressed={listening}>{listening ? "Stop" : "Say it"}</Button> : null}
          <Button onClick={() => fill(said, false)} disabled={!said.trim()}>Fill in</Button>
        </div>
        {heard ? <p role="status" className="flex flex-wrap items-center gap-2 rounded-[12px] bg-side px-3.5 py-3 text-[15px]">{heard}
          <Button variant="ghost" icon="speaker" onClick={() => speak(heard)}>Read it back</Button></p> : null}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {field("horse", "Horse", FIELD.name)}
        {field("event", "Event", FIELD.place)}
        <label className="field" htmlFor={`${id}-date`}>Date<input id={`${id}-date`} name="date" type="date" defaultValue={today} max={today} required className="input" /></label>
        {field("time", "Time", FIELD.time, "decimal")}
        {field("place", "Placing", FIELD.placeDigits, "numeric")}
        {field("division", "Division", FIELD.division)}
        {field("money", "Money won (USD)", FIELD.moneyDigits, "decimal")}
        <label className="field" htmlFor={`${id}-who`}>Who sees it
          <select id={`${id}-who`} name="audience" defaultValue={audience} className="input">{WHO.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      </div>
    </div>
  );
}
