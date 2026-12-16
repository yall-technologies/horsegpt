"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/icons";
import { callFor, lineLength, pointAlong, ride, type ArenaKind, type Step } from "@/lib/learn/arena";
import { ArenaSvg } from "./arena-svg";
import { useCanSpeak } from "./use-can-speak";

// Practise a pattern: the path draws itself step by step, the horse marker moves, and the caller reads each step aloud.
export function PatternPlayer({ kind, steps, title }: { kind: ArenaKind; steps: Step[]; title: string }) {
  const { points, legs } = useMemo(() => ride(kind, steps), [kind, steps]);
  const lens = useMemo(() => legs.map(lineLength), [legs]);
  const total = Math.max(0.001, lens.reduce((a, b) => a + b, 0));
  const [step, setStep] = useState(-1); // -1 = before the first step
  const [t, setT] = useState(1); // 0..1 within the current leg
  const [playing, setPlaying] = useState(false);
  const [caller, setCaller] = useState(true);
  const [secs, setSecs] = useState(4);
  const raf = useRef(0);
  const canSpeak = useCanSpeak();

  const horse = step < 0 ? points[0] ?? null : pointAlong(legs[step], t);
  const progress = step < 0 ? 0 : (lens.slice(0, step).reduce((a, b) => a + b, 0) + lens[step] * t) / total;

  function say(i: number) {
    if (!caller || !canSpeak || !steps[i]) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(callFor(steps[i], kind)));
  }
  function go(i: number, animate = true) {
    cancelAnimationFrame(raf.current);
    const n = Math.max(-1, Math.min(steps.length - 1, i));
    setStep(n);
    if (n >= 0) say(n);
    if (!animate || n < 0) { setT(1); return; }
    const start = performance.now();
    const dur = Math.min(secs * 800, 600 + lens[n] * 60);
    setT(0);
    const tick = (now: number) => {
      const f = Math.min(1, (now - start) / dur);
      setT(f);
      if (f < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }

  useEffect(() => {
    if (!playing) return;
    const end = step >= steps.length - 1;
    const id = setTimeout(() => (end ? setPlaying(false) : go(step + 1)), step < 0 ? 300 : end ? 1500 : secs * 1000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, step, secs]);
  useEffect(() => () => { cancelAnimationFrame(raf.current); if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel(); }, []);

  const cur = step >= 0 ? steps[step] : null;
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="rounded-[16px] border border-line bg-card p-2 md:p-3">
        <ArenaSvg kind={kind} points={points} progress={progress} horse={horse} highlight={cur?.at ?? null} title={`${title}: arena with the path`} className="mx-auto max-h-[42dvh] w-full lg:max-h-[70dvh]" />
      </div>
      <div className="grid content-start gap-4">
        <div className="rounded-[16px] border border-line bg-side p-4" aria-live="polite">
          <p className="text-[14px] font-semibold text-muted">{cur ? `Step ${step + 1} of ${steps.length}` : `${steps.length} steps`}</p>
          <p className="mt-1 text-[20px] font-bold leading-snug">{cur ? callFor(cur, kind) : "Press Play to ride it through, or step through it yourself."}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="icon" onClick={() => { setPlaying(false); go(step - 1, false); }} disabled={step < 0} aria-label="Previous step"><Icon name="chevronLeft" /></Button>
          <Button variant="primary" icon={playing ? "pause" : "play"} onClick={() => { if (playing) setPlaying(false); else { if (step >= steps.length - 1) go(-1, false); setPlaying(true); } }}>
            {playing ? "Pause" : step >= steps.length - 1 ? "Play again" : step < 0 ? "Play" : "Keep playing"}
          </Button>
          <Button variant="secondary" size="icon" onClick={() => { setPlaying(false); go(step + 1); }} disabled={step >= steps.length - 1} aria-label="Next step"><Icon name="chevronRight" /></Button>
          <Button variant="ghost" onClick={() => { setPlaying(false); go(-1, false); }}>Start over</Button>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex min-h-11 items-center gap-2 font-semibold">
            <input type="checkbox" checked={caller} onChange={(e) => setCaller(e.target.checked)} className="h-5 w-5 accent-[var(--color-teal)]" />
            Read each step aloud
          </label>
          <label className="inline-flex min-h-11 items-center gap-2">
            <span className="font-semibold">Time per step</span>
            <select value={secs} onChange={(e) => setSecs(Number(e.target.value))} className="input min-h-11 w-auto py-1">
              {[3, 4, 6, 8, 12].map((s) => <option key={s} value={s}>{s} seconds</option>)}
            </select>
          </label>
        </div>
        {!canSpeak && caller && <p className="text-[14px] text-muted">This browser can&apos;t read aloud, so the steps show here only.</p>}
        <ol className="grid gap-1.5">
          {steps.map((s, i) => (
            <li key={i}>
              <button type="button" onClick={() => { setPlaying(false); go(i); }} aria-current={i === step ? "step" : undefined}
                className={cx("flex min-h-12 w-full items-start gap-3 rounded-[12px] border px-3 py-2 text-left",
                  i === step ? "border-teal bg-teal-soft" : "border-line bg-card hover:bg-soft")}>
                <span className="grid h-8 min-w-8 place-items-center rounded-[8px] bg-soft px-1.5 text-[14px] font-bold">{s.at}</span>
                <span><span className="block font-semibold capitalize">{s.gait}</span><span className="block text-[15px] text-muted">{s.movement}</span></span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
