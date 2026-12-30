"use client";
import { useState, useTransition } from "react";
import { Button } from "@core/ui";
import { addLater } from "../../actions/add-later";
import { DAY_MS, HOUR_MS } from "../../config/ui";
import { laterHow } from "../../domain/later-words";
import type { LaterState, Repeats } from "../../domain/types";
import { boxTime } from "../../domain/when";

const REPEATS: readonly [Repeats, string][] = [["none", "Just once"], ["daily", "Every day"], ["weekly", "Every week"], ["monthly", "Every month"]];

/** Writes a message to go out later, or sets a reminder about one. Times are the phone's own. */
export function LaterForm({ chat, kind, body, message, days, state, onDone }: { chat: string; kind: "send" | "remind"; body: string; message?: string; days: number; state: LaterState; onDone: () => void }) {
  const [text, setText] = useState(body);
  const [limits] = useState(() => { const now = Date.now(); return { start: boxTime(new Date(now + HOUR_MS)), min: boxTime(new Date(now)), max: boxTime(new Date(now + days * DAY_MS)) }; });
  const [when, setWhen] = useState(limits.start);
  const [repeats, setRepeats] = useState<Repeats>("none");
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, run] = useTransition();
  const save = () => run(async () => {
    const due = new Date(when);
    if (Number.isNaN(due.getTime()) || due.getTime() <= Date.now()) { setProblem("Pick a time that hasn't passed."); return; }
    const r = await addLater({ chat, kind, body: text.trim(), due: due.toISOString(), repeats, message });
    if (r.ok) setSaved(true); else setProblem(r.error);
  });
  if (saved) return <div className="grid gap-4"><p role="status" className="notice">Set. <span>{laterHow(kind, state)}</span> See it under Send later in your messages.</p><Button variant="primary" onClick={onDone}>Done</Button></div>;
  return (
    <div className="grid gap-4">
      {kind === "send" ? <div className="field"><label htmlFor="later-t">Message</label><textarea id="later-t" value={text} onChange={(e) => setText(e.target.value)} rows={3} className="input" /></div> : null}
      <div className="field"><label htmlFor="later-w">When</label><input id="later-w" type="datetime-local" value={when} min={limits.min} max={limits.max} onChange={(e) => setWhen(e.target.value)} className="input" /></div>
      <div className="field"><label htmlFor="later-r">How often</label><select id="later-r" value={repeats} onChange={(e) => setRepeats(e.target.value as Repeats)} className="input">{REPEATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
      {state === "timed" ? null : <p className="notice">{laterHow(kind, state)}</p>}
      {problem ? <p role="alert" className="error-box">{problem}</p> : null}
      <Button variant="primary" disabled={busy || !text.trim()} onClick={save}>{kind === "send" ? "Set to send" : "Set the reminder"}</Button>
    </div>
  );
}
