"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { callText, type PracticeTest } from "../domain/dressage";
import { DressageArena } from "./dressage-arena";

import { need } from "@core/data/need";
import { useBrowserValue } from "@core/ui/use-browser-value";
const PAUSE = { start: 6, min: 2, max: 30 };
const RATE = 0.95;
const MS = 1000;
// One practice test in three ways: Learn (step by step), Read out (the phone calls it), Practise (each movement drawn).
type Mode = "learn" | "read" | "practise";

export function DressagePlayer({ test }: { test: PracticeTest }) {
  const id = useId();
  const [mode, setMode] = useState<Mode>("learn");
  const [i, setI] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const [pause, setPause] = useState(PAUSE.start);
  const canSpeak = useBrowserValue(() => "speechSynthesis" in window, true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const playing = useRef(false);
  // Counts what has been said, so a cut-off line that still reports "finished" can't move the test on.
  const turn = useRef(0);
  const count = test.movements.length;
  const m = need(test.movements[i], "test.movements[i]");


  const stopSpeech = useCallback(() => {
    playing.current = false;
    if (timer.current) clearTimeout(timer.current);
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);
  useEffect(() => stopSpeech, [stopSpeech]);

  const pauseRef = useRef(pause);
  useEffect(() => { pauseRef.current = pause; }, [pause]);

  const say = useCallback((first: number) => {
    if (!("speechSynthesis" in window)) return;
    const speak = (idx: number) => {
      const mine = ++turn.current;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(callText(need(test.movements[idx], "test.movements[idx]")));
      u.rate = RATE;
      u.onend = () => {
        if (!playing.current || mine !== turn.current) return;
        if (idx + 1 >= test.movements.length) { playing.current = false; setSpeaking(false); return; }
        timer.current = setTimeout(() => { if (playing.current) { setI(idx + 1); speak(idx + 1); } }, pauseRef.current * MS);
      };
      window.speechSynthesis.speak(u);
    };
    speak(first);
  }, [test.movements]);

  const start = () => { playing.current = true; setSpeaking(true); say(i); };
  const again = () => { if (timer.current) clearTimeout(timer.current); say(i); };
  const go = (to: number) => {
    const n = Math.max(0, Math.min(count - 1, to));
    setI(n);
    if (playing.current) { if (timer.current) clearTimeout(timer.current); say(n); }
  };

  const modes: [Mode, string][] = [["learn", "Learn"], ["read", "Read out"], ["practise", "Practise"]];
  return (
    <div className="grid gap-4">
      <div role="tablist" aria-label="How to use this test" className="flex flex-wrap gap-2">
        {modes.map(([k, label]) => (
          <button key={k} role="tab" type="button" id={`${id}-${k}`} aria-selected={mode === k} aria-controls={`${id}-panel`}
            onClick={() => { if (k !== "read") stopSpeech(); setMode(k); }}
            className={cx("min-h-12 rounded-[12px] border-[1.5px] px-5 font-semibold", mode === k ? "border-teal bg-teal text-white" : "border-line bg-card hover:bg-soft")}>{label}</button>
        ))}
      </div>

      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${mode}`} className={cx("grid gap-4", mode === "learn" && "lg:grid-cols-2 lg:items-start")}>
        {mode === "learn" && (
          <ol className="grid gap-2">
            {test.movements.map((mv, k) => (
              <li key={mv.n}>
                <button type="button" onClick={() => setI(k)} aria-current={k === i ? "step" : undefined}
                  className={cx("grid w-full gap-1 rounded-[14px] border p-3 text-left", k === i ? "border-teal bg-teal-soft" : "border-line bg-card hover:bg-soft")}>
                  <span className="flex flex-wrap items-baseline gap-2"><span className="num font-bold">{mv.n}.</span><span className="font-bold">{mv.at}</span><span className="rounded-full bg-side px-2 text-[13px] font-semibold text-muted">{mv.gait}</span></span>
                  <span>{mv.text}</span>
                  {k === i && <span className="text-[15px] text-teal-dark"><span className="font-semibold">Tip: </span>{mv.tip}</span>}
                </button>
              </li>
            ))}
          </ol>
        )}

        {mode === "read" && (
          <div className="grid gap-4 rounded-[16px] border border-line bg-side p-4">
            {!canSpeak && <p role="alert" className="error-box">This browser can&rsquo;t read aloud. Try Chrome or Safari, or use Learn mode and read it yourself.</p>}
            <p className="text-[15px] text-muted">Put your phone where you can hear it (or use one earbud). It reads each movement, waits, then reads the next.</p>
            <div className="grid gap-1">
              <label htmlFor={`${id}-pause`} className="font-semibold">Wait between movements: {pause} seconds</label>
              <input id={`${id}-pause`} type="range" min={PAUSE.min} max={PAUSE.max} step={1} value={pause} onChange={(e) => setPause(Number(e.target.value))} className="min-h-11 w-full accent-[#095751]" />
            </div>
            <div className="flex flex-wrap gap-2">
              {speaking ? <Button variant="primary" icon="stop" onClick={stopSpeech}>Pause</Button>
                : <Button variant="primary" icon="mic" onClick={start} disabled={!canSpeak}>{i === 0 ? "Start reading" : "Carry on reading"}</Button>}
              <Button onClick={again} disabled={!canSpeak}>Say this one again</Button>
            </div>
          </div>
        )}

        <div className={cx("grid gap-4", mode === "learn" && "lg:sticky lg:top-4")}>
          {mode === "practise" && <DressageArena test={test} index={i} showAll />}

          <div className="grid gap-2 rounded-[16px] border border-line bg-card p-4" aria-live="polite" data-testid="dressage-current">
            <p className="text-[14px] font-semibold text-muted">Movement {m.n} of {count}</p>
            <p className="text-[20px] font-bold">{m.at}</p>
            <p className="text-[18px]">{m.text}</p>
            {mode !== "learn" && <p className="text-[15px] text-teal-dark"><span className="font-semibold">Tip: </span>{m.tip}</p>}
          </div>
          <div className="flex gap-2">
            <Button onClick={() => go(i - 1)} disabled={i === 0} className="flex-1">Back</Button>
            <Button variant="primary" onClick={() => go(i + 1)} disabled={i === count - 1} className="flex-1">Next movement</Button>
          </div>
          {mode === "learn" && <DressageArena test={test} index={i} />}
        </div>
      </div>
    </div>
  );
}
