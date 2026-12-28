"use client";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { saveRunAction } from "../actions/save-run";
import { LONGEST } from "../domain/form";
import { keepTyped } from "@core/ui/keep-typed";
import { Field, FormNote, Select, TextArea, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { PATTERNS, formatMs, patternOf, segmentsFromMarks, splitLabel, type PatternKey } from "../domain/runs";
import { useToolAction } from "./use-tool-action";
import { useOnHydrated } from "@core/ui/use-on-hydrated";
import { HorseOptions } from "@/components/horses/horse-options";

// Run timer. Times come from clock timestamps (not a ticking counter), so it stays right if the screen
// locks or the phone switches apps. The state is kept on this device, so a reload doesn't lose a run.
type State = { pattern: PatternKey; startAt: number | null; marks: number[]; stopMs: number | null; saved?: boolean };
const KEY = "hg_run_timer";
/** Free laps stop here: with the last one that is as many split times as a saved run takes. */
const MOST_LAPS = 39;
const fresh = (pattern: PatternKey): State => ({ pattern, startAt: null, marks: [], stopMs: null });

export function RunTimer({ horses, today }: { horses: { id: string; name: string }[]; today: string }) {
  const id = useId();
  const [s, setS] = useState<State>(fresh("barrels"));
  const [now, setNow] = useState(0);
  const raf = useRef<number | null>(null);
  const [restored, setRestored] = useState(false);
  // Kept with the run, so a reload after saving can't save it a second time.
  const [result, action, pending] = useToolAction(saveRunAction, () => setS((p) => (p.stopMs === null ? p : { ...p, saved: true })));

  // Restore a run in progress (for example after the screen locked and the page reloaded).
  useOnHydrated(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as State | null;
      if (saved && patternOf(saved.pattern)) setS(saved);
    } catch { /* nothing saved */ }
    setRestored(true);
  });
  // Not before the restore above, or the empty clock would overwrite the run we came back for.
  useEffect(() => { if (restored) try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } }, [s, restored]);

  const running = s.startAt !== null && s.stopMs === null;
  useEffect(() => {
    if (!running) return;
    const tick = () => { setNow(Date.now()); raf.current = requestAnimationFrame(tick); };
    raf.current = requestAnimationFrame(tick);
    return () => { if (raf.current) cancelAnimationFrame(raf.current); };
  }, [running]);

  const labels = patternOf(s.pattern)?.splits ?? null;
  const elapsed = s.stopMs ?? (s.startAt !== null ? Math.max(0, now - s.startAt) : 0);

  const tap = useCallback(() => {
    const t = Date.now();
    setS((p) => {
      if (p.stopMs !== null) return p; // stopped: Reset first
      if (p.startAt === null) return { ...p, startAt: t, marks: [] };
      const at = t - p.startAt;
      const ls = patternOf(p.pattern)?.splits ?? null;
      const marks = [...p.marks, at];
      if (ls && marks.length >= ls.length) return { ...p, marks, stopMs: at };
      return marks.length >= MOST_LAPS ? { ...p, marks, stopMs: at } : { ...p, marks };
    });
    setNow(t);
  }, []);
  const stop = useCallback(() => {
    const t = Date.now();
    setS((p) => (p.startAt === null || p.stopMs !== null ? p : { ...p, marks: p.marks.length ? [...p.marks, t - p.startAt] : [], stopMs: t - p.startAt }));
  }, []);
  const reset = () => { setS(fresh(s.pattern)); setNow(0); };

  // Space bar = tap; Escape = stop. Not while typing in a box.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.closest("input, textarea, select, [contenteditable]") || (el.tagName === "BUTTON" && !el.dataset.tap))) return;
      if (e.code === "Space") { e.preventDefault(); if (!e.repeat) tap(); } // holding it down is one tap
      if (e.key === "Escape") stop();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tap, stop]);

  const nextLabel = s.startAt === null ? "Start" : labels ? (labels[s.marks.length] ?? "Stop") : "Lap";
  const segs = segmentsFromMarks(s.marks);
  const done = s.stopMs !== null;

  return (
    <div className="grid gap-4">
      <Field label="Pattern" htmlFor={`${id}-p`} hint="Each tap marks the next split. The last split stops the clock.">
        <Select id={`${id}-p`} value={s.pattern} disabled={running} aria-describedby={`${id}-p-hint`}
          onChange={(e) => setS(fresh(e.target.value as PatternKey))}>
          {PATTERNS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
        </Select>
      </Field>

      <button type="button" data-tap="1" onClick={tap} disabled={done}
        className={cx("grid min-h-[44vh] w-full select-none place-items-center rounded-[20px] border-2 p-6 text-center touch-manipulation md:min-h-[360px]",
          done ? "border-line bg-side" : running ? "border-teal bg-teal-soft active:bg-[#cfe8e3]" : "border-teal bg-card hover:bg-soft")}>
        <span className="grid gap-3">
          <span className="num block text-[64px] font-bold leading-none tracking-tight md:text-[88px]" data-testid="timer-display" aria-live="off">{formatMs(elapsed, 2)}</span>
          <span className="block text-[20px] font-bold text-teal-dark">{done ? "Done" : nextLabel}</span>
          <span className="block text-[15px] text-muted">{done ? "Save it below, or reset for another run." : running ? "Tap anywhere in this box (or press space) for each split." : "Tap anywhere in this box, or press the space bar, to start."}</span>
        </span>
      </button>

      <div className="flex flex-wrap gap-2">
        <Button variant="danger" onClick={stop} disabled={!running} icon="stop">Stop</Button>
        <Button onClick={reset} disabled={s.startAt === null} icon="retry">Reset</Button>
      </div>

      {s.marks.length > 0 && (
        <section aria-labelledby={`${id}-splits`} className="rounded-[16px] border border-line bg-card p-4">
          <h2 id={`${id}-splits`} className="mb-2">Splits</h2>
          <ol className="grid gap-1" data-testid="timer-splits">
            {segs.map((v, i) => (
              <li key={i} className="flex justify-between gap-3 border-b border-line py-1.5 last:border-0">
                <span>{splitLabel(s.pattern, i)}</span>
                <span className="num font-semibold">{formatMs(v, 2)} s <span className="font-normal text-muted">(at {formatMs((s.marks[i] ?? 0), 2)})</span></span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {done && (
        <section aria-labelledby={`${id}-save`} className="rounded-[16px] border border-line bg-side p-4">
          <h2 id={`${id}-save`} className="mb-3">Save this run</h2>
          {s.saved ? (
            <div className="grid gap-3">
              <FormNote result={result?.ok ? { ok: true, message: result.message } : { ok: true, message: "This run is in your log." }} />
              <div className="flex flex-wrap gap-2">
                <Link href="/tools/runs" className="inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] border-teal bg-teal px-5 font-semibold text-white no-underline hover:bg-teal-dark hover:text-white">See your run analysis</Link>
                <Button onClick={reset} icon="retry">Time another run</Button>
              </div>
            </div>
          ) : (
            <form action={action} onSubmit={keepTyped(action)} className="grid gap-4">
              <input type="hidden" name="source" value="timer" />
              <input type="hidden" name="ms" value={Math.round(s.stopMs!)} />
              <input type="hidden" name="splits" value={segs.length > 1 ? segs.map(Math.round).join(",") : ""} />
              <input type="hidden" name="pattern" value={s.pattern} />
              <div className="grid items-start gap-4 md:grid-cols-2">
                <Field label="Horse" htmlFor={`${id}-h`}>
                  <Select id={`${id}-h`} name="horse" defaultValue={horses[0]?.id ?? ""}>
                    <HorseOptions horses={horses} />
                    <option value="">No horse (or not on my list)</option>
                  </Select>
                </Field>
                <Field label="Date" htmlFor={`${id}-d`}><TextInput id={`${id}-d`} name="date" type="date" defaultValue={today} max={today} required /></Field>
                <Field label="Where (optional)" htmlFor={`${id}-e`} hint="Home arena, a show or jackpot name."><TextInput id={`${id}-e`} name="event" maxLength={LONGEST.event} aria-describedby={`${id}-e-hint`} /></Field>
                <Field label="Notes (optional)" htmlFor={`${id}-n`}><TextArea id={`${id}-n`} name="notes" maxLength={LONGEST.notes} rows={2} /></Field>
              </div>
              <Button type="submit" variant="primary" disabled={pending} className="justify-self-start">{pending ? "Saving…" : `Save ${formatMs(s.stopMs!, 2)} s run`}</Button>
              <FormNote result={result ? { ok: result.ok, message: result.message } : null} />
            </form>
          )}
        </section>
      )}
    </div>
  );
}
