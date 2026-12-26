"use client";
import { useRef, useState } from "react";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { toRunInput } from "../domain/day-input";
import type { RunInput, ScoreRun } from "../domain/day-run";
import { DayRunCard } from "./day-run-card";
import { useRunQueue } from "./day-use-run-queue";
import { HandTimer } from "./timer-hand";
import { TimerImport } from "./timer-import";

const pick = (on: boolean) => cx("inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-[12px] border-[1.5px] px-4 font-semibold", on ? "border-teal bg-teal-soft" : "border-line bg-card");

// Scorer screen: one big box per run in the order of go (one per judge when a class has several).
export function DayScorer({ eventId, classId, runs, judges, penalty }: { eventId: string; classId: string; runs: ScoreRun[]; judges: number; penalty: number }) {
  const judged = judges > 1;
  const [picked, setPicked] = useState<"time" | "score">("time");
  const mode = judged ? "score" : picked;
  const [values, setValues] = useState<Record<string, string>>({});
  const [taps, setTaps] = useState<Record<string, number>>({});
  const [kb, setKb] = useState(false);
  const [kbValue, setKbValue] = useState("");
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});
  const kbRef = useRef<HTMLInputElement>(null);
  const { local, setLocal, announce, setAnnounce, flush } = useRunQueue(eventId, classId);

  const done = (r: ScoreRun) => Boolean(local[`${r.entryId}:0`] ?? r.saved);
  const nextOpen = runs.find((r) => !done(r));
  const how = (entry: string, judge?: number) => ({ mode, taps: taps[entry], each: penalty, judge });
  const clear = (list: RunInput[]) => {
    setValues((v) => ({ ...v, ...Object.fromEntries(list.map((x) => [x.judge ? `${x.entry}:${x.judge}` : x.entry, ""])) }));
    setTaps((t) => ({ ...t, ...Object.fromEntries(list.map((x) => [x.entry, 0])) }));
  };
  const fail = (key: string, message: string) => setLocal((s) => ({ ...s, [key]: { time: null, code: null, score: null, state: "error", message } }));

  /** Turns the filled boxes of these runs into saves; a box that can't be read keeps its text and says why. */
  const collect = (list: ScoreRun[]) => list.flatMap((r) => (judged ? Array.from({ length: judges }, (_, i) => i + 1) : [undefined]).flatMap((j) => {
    const raw = (values[j ? `${r.entryId}:${j}` : r.entryId] ?? "").trim();
    if (!raw) return [];
    const x = toRunInput(r.entryId, raw, how(r.entryId, j));
    if (typeof x !== "string") return [x];
    fail(`${r.entryId}:${j ?? 0}`, x);
    return [];
  }));
  const send = (list: RunInput[]) => { if (list.length) { clear(list); void flush(list); } };
  const saveRun = (r: ScoreRun) => {
    const list = collect([r]);
    if (!list.length) {
      const empty = Object.keys(values).every((k) => !k.startsWith(r.entryId) || !values[k]?.trim());
      if (empty) fail(`${r.entryId}:0`, judged ? "Type at least one judge's score." : "Type a time or pick a no-time code.");
      return;
    }
    send(list);
    if (judged) return;
    const next = runs.slice(runs.indexOf(r) + 1).find((y) => !done(y));
    if (next) inputs.current[next.entryId]?.focus();
  };
  const saveCode = (r: ScoreRun, code: string) => {
    const x = toRunInput(r.entryId, code, { mode });
    if (typeof x !== "string") send([x]);
  };

  const kbEnter = () => {
    if (!nextOpen) { setAnnounce("Every run already has a time."); return; }
    const x = toRunInput(nextOpen.entryId, kbValue, how(nextOpen.entryId));
    if (typeof x === "string") { setAnnounce(x); return; }
    setAnnounce(`Draw ${nextOpen.draw} (${nextOpen.horse}): ${kbValue.trim()}`);
    setKbValue("");
    send([x]);
    kbRef.current?.focus();
  };

  const filled = Object.values(values).filter((v) => v.trim()).length;

  return (
    <div className="grid gap-4">
      <p role="status" aria-live="polite" className={cx("rounded-[12px] px-3 py-2 font-semibold", announce ? "border border-line bg-card" : "sr-only")}>{announce}</p>

      {!judged && (
        <fieldset className="flex flex-wrap items-center gap-2">
          <legend className="sr-only">What you enter</legend>
          {(["time", "score"] as const).map((m) => (
            <label key={m} className={pick(mode === m)}>
              <input type="radio" name="mode" value={m} checked={mode === m} onChange={() => setPicked(m)} className="h-5 w-5" />{m === "time" ? "Times" : "Scores"}
            </label>
          ))}
          <label className={pick(kb)}>
            <input type="checkbox" checked={kb} onChange={(e) => { setKb(e.target.checked); setTimeout(() => kbRef.current?.focus(), 0); }} className="h-5 w-5" />Keyboard timer
          </label>
        </fieldset>
      )}

      {!judged && kb && (
        <div className="grid gap-2 rounded-[16px] border-2 border-teal bg-card p-4">
          <label htmlFor="kb-in" className="font-semibold">Timer input {nextOpen ? <span className="font-normal">(next: draw {nextOpen.draw}, {nextOpen.horse})</span> : null}</label>
          <input id="kb-in" ref={kbRef} value={kbValue} onChange={(e) => setKbValue(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); kbEnter(); } }}
            inputMode="decimal" autoComplete="off" className="input min-h-16 text-[28px] font-bold num" aria-describedby="kb-hint" />
          <p id="kb-hint" className="text-[15px] text-muted">Plug in a USB timer that types times like a keyboard and keep this box selected. Each time it sends (ending with Enter) fills the next run and saves it.</p>
        </div>
      )}

      {mode === "time" && (
        <HandTimer forWho={nextOpen ? `#${nextOpen.draw} ${nextOpen.horse}` : null}
          onStop={(time) => { if (nextOpen) { setValues((v) => ({ ...v, [nextOpen.entryId]: time })); setAnnounce(`Draw ${nextOpen.draw} (${nextOpen.horse}): ${time}. Check it, then save.`); } }} />
      )}

      <ol className="grid gap-3" aria-label="Runs in the order of go">
        {runs.map((r) => (
          <DayRunCard key={r.entryId} run={r} mode={mode} judges={judges} next={nextOpen?.entryId === r.entryId} penalty={penalty} taps={taps[r.entryId] ?? 0}
            values={values} local={local} inputs={inputs.current} onType={(k, v) => setValues((s) => ({ ...s, [k]: v }))}
            onTaps={(n) => setTaps((t) => ({ ...t, [r.entryId]: Math.max(0, n) }))} onSave={() => saveRun(r)} onCode={(c) => saveCode(r, c)} />
        ))}
      </ol>

      {!judged && <TimerImport runs={runs} onFill={(f) => setValues((v) => ({ ...v, ...f }))} />}

      {filled > 0 && (
        <div className="sticky bottom-2 z-10 rounded-[16px] border border-line bg-card p-3 shadow">
          <Button variant="primary" className="w-full" onClick={() => send(collect(runs))}>Save {filled} filled run{filled > 1 ? "s" : ""}</Button>
        </div>
      )}
    </div>
  );
}
