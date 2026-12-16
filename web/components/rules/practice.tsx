"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";

const noop = () => () => {};

// Practice mode: reads the pattern's steps aloud one at a time (browser speech), highlighting the current step.
// Works without speech too: "Next step" moves on by hand.
export function Practice({ name, steps }: { name: string; steps: string[] }) {
  const [at, setAt] = useState<number | null>(null);
  const [voice, setVoice] = useState(true);
  const canSpeak = useSyncExternalStore(noop, () => "speechSynthesis" in window, () => false);
  const run = useRef(0);

  useEffect(() => {
    return () => { if ("speechSynthesis" in window) window.speechSynthesis.cancel(); };
  }, []);

  function say(i: number, token: number) {
    setAt(i);
    if (!voice || !canSpeak) return;
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(`Step ${i + 1}. ${steps[i]}`);
    u.rate = 0.95;
    u.onend = () => {
      if (run.current !== token) return;
      if (i + 1 < steps.length) window.setTimeout(() => run.current === token && say(i + 1, token), 900);
      else setAt(null);
    };
    synth.speak(u);
  }

  function start() { run.current += 1; say(0, run.current); }
  function stop() { run.current += 1; if (canSpeak) window.speechSynthesis.cancel(); setAt(null); }
  function next() {
    if (at === null) return start();
    run.current += 1;
    if (at + 1 < steps.length) say(at + 1, run.current); else stop();
  }

  const going = at !== null;
  return (
    <section aria-labelledby="practice-h" className="grid gap-3 rounded-[16px] border border-line bg-side p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="practice-h" className="text-[19px]">Practice: {name}</h2>
        {canSpeak && (
          <label className="inline-flex min-h-11 items-center gap-2 text-[15px]">
            <input type="checkbox" checked={voice} onChange={(e) => setVoice(e.target.checked)} className="h-5 w-5 accent-[var(--color-teal)]" />
            Read steps aloud
          </label>
        )}
      </div>
      <p role="status" aria-live="polite" className="text-muted">
        {going ? `Step ${at + 1} of ${steps.length}` : canSpeak ? "Press start and the steps are read to you, one at a time." : "Press start, then Next step to move through the pattern."}
      </p>
      <ol className="grid gap-2">
        {steps.map((s, i) => (
          <li key={i} aria-current={at === i ? "step" : undefined}
            className={cx("flex gap-3 rounded-[12px] border px-3 py-2.5", at === i ? "border-teal bg-teal-soft font-semibold" : "border-line bg-card")}>
            <span className="num w-6 shrink-0 font-bold text-teal">{i + 1}</span><span>{s}</span>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        {!going ? <Button variant="primary" icon="mic" onClick={start}>Start practice</Button>
          : <Button variant="secondary" icon="stop" onClick={stop}>Stop</Button>}
        <Button variant="secondary" icon="arrowRight" onClick={next}>Next step</Button>
      </div>
    </section>
  );
}
