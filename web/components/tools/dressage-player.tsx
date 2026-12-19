"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { arenaLength, arenaLetters, callText, resolvePath, type PracticeTest } from "@/lib/tools/dressage";

import { need } from "@core/data/need";
// One practice test in three ways: Learn (step by step), Read out (the phone calls it), Practise (each movement drawn).
type Mode = "learn" | "read" | "practise";

function Arena({ test, index, showAll }: { test: PracticeTest; index: number; showAll?: boolean }) {
  const L = arenaLetters(test.arena);
  const len = arenaLength(test.arena);
  const pad = 3;
  const W = 20 + pad * 2, H = len + pad * 2;
  const tx = (x: number) => x + pad, ty = (y: number) => len - y + pad; // A at the bottom, C at the top
  const m = need(test.movements[index], "test.movements[index]");
  const pts = resolvePath(m, test.arena);
  const line = (p: { x: number; y: number }[]) => p.map((q) => `${tx(q.x)},${ty(q.y)}`).join(" ");
  const last = pts[pts.length - 1], prev = pts[pts.length - 2];
  const ang = prev && last ? Math.atan2(ty(last.y) - ty(prev.y), tx(last.x) - tx(prev.x)) : 0;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto h-auto max-h-[62vh] w-full max-w-[360px]" role="img" data-testid="dressage-arena"
      aria-label={`${test.arena === "20x40" ? "20 by 40" : "20 by 60"} metre arena. Movement ${m.n}: ${m.at}, ${m.text}`}>
      <rect x={pad} y={pad} width={20} height={len} fill="#F8F4EA" stroke="#14201F" strokeWidth={0.25} />
      {Object.entries(L).map(([k, p]) => {
        const onSide = p.x === 0 || p.x === 20 || p.y === 0 || p.y === len;
        const lx = p.x === 0 ? tx(p.x) - 1.6 : p.x === 20 ? tx(p.x) + 1.6 : tx(p.x);
        const ly = p.y === 0 ? ty(p.y) + 2 : p.y === len ? ty(p.y) - 1.2 : ty(p.y) + 0.6;
        return (
          <g key={k}>
            {!onSide && <circle cx={tx(p.x)} cy={ty(p.y)} r={0.35} fill="#45504E" />}
            <text x={onSide ? lx : tx(p.x) + 1} y={onSide ? ly : ty(p.y) + 0.6} fontSize={1.8} fontWeight={700} textAnchor="middle" fill="#14201F">{k}</text>
          </g>
        );
      })}
      {showAll && test.movements.slice(0, index).map((pm) => (
        <polyline key={pm.n} points={line(resolvePath(pm, test.arena))} fill="none" stroke="#C9BFA8" strokeWidth={0.35} strokeLinejoin="round" />
      ))}
      <polyline points={line(pts)} fill="none" stroke="#095751" strokeWidth={0.6} strokeLinejoin="round" strokeLinecap="round" />
      {pts[0] && <circle cx={tx(pts[0].x)} cy={ty(pts[0].y)} r={0.8} fill="#095751" />}
      {last && prev && (
        <polygon points="0,-1 2,0 0,1" fill="#095751" transform={`translate(${tx(last.x)} ${ty(last.y)}) rotate(${(ang * 180) / Math.PI})`} />
      )}
    </svg>
  );
}

export function DressagePlayer({ test }: { test: PracticeTest }) {
  const id = useId();
  const [mode, setMode] = useState<Mode>("learn");
  const [i, setI] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const [pause, setPause] = useState(6);
  const [canSpeak, setCanSpeak] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const playing = useRef(false);
  const count = test.movements.length;
  const m = need(test.movements[i], "test.movements[i]");

  useEffect(() => { setCanSpeak(typeof window !== "undefined" && "speechSynthesis" in window); }, []); // eslint-disable-line react-hooks/set-state-in-effect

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
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(callText(need(test.movements[idx], "test.movements[idx]")));
      u.rate = 0.95;
      u.onend = () => {
        if (!playing.current) return;
        if (idx + 1 >= test.movements.length) { playing.current = false; setSpeaking(false); return; }
        timer.current = setTimeout(() => { if (playing.current) { setI(idx + 1); speak(idx + 1); } }, pauseRef.current * 1000);
      };
      window.speechSynthesis.speak(u);
    };
    speak(first);
  }, [test.movements]);

  const start = () => { playing.current = true; setSpeaking(true); say(i); };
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

      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${mode}`} className="grid gap-4">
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
              <input id={`${id}-pause`} type="range" min={2} max={30} step={1} value={pause} onChange={(e) => setPause(Number(e.target.value))} className="min-h-11 w-full accent-[#095751]" />
            </div>
            <div className="flex flex-wrap gap-2">
              {speaking ? <Button variant="primary" icon="stop" onClick={stopSpeech}>Pause</Button>
                : <Button variant="primary" icon="mic" onClick={start} disabled={!canSpeak}>{i === 0 ? "Start reading" : "Carry on reading"}</Button>}
              <Button onClick={() => { if (canSpeak) say(i); }} disabled={!canSpeak}>Say this one again</Button>
            </div>
          </div>
        )}

        {mode === "practise" && <Arena test={test} index={i} showAll />}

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
        {mode === "learn" && <div className="md:hidden"><Arena test={test} index={i} /></div>}
      </div>
    </div>
  );
}
