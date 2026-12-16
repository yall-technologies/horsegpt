"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { LearnIcon } from "./icons";
import { useSpeech } from "./speech";

// Practise mode: one step at a time, in big type, with big Back / Next buttons. Each step can be read aloud
// (the browser's own voice), so a rider can hear the next move from the saddle.
export function Practise({ title, steps }: { title: string; steps: string[] }) {
  const id = useId();
  const s = useSpeech();
  const [at, setAt] = useState<number | null>(null); // null = not started; steps.length = finished
  const [aloud, setAloud] = useState(true);
  const heading = useRef<HTMLHeadingElement>(null);
  const { speak, stop } = s;

  useEffect(() => {
    if (at === null) return;
    heading.current?.focus();
    if (!aloud) { stop(); return; }
    if (at < steps.length) speak(`Step ${at + 1}. ${steps[at]}`);
    else speak(`You finished ${title}.`);
  }, [at, aloud, steps, title, speak, stop]);

  if (!steps.length) return <p className="text-muted">Add steps to this pattern to practise it.</p>;

  if (at === null) {
    return (
      <section aria-labelledby={`${id}-p`} className="grid gap-3 rounded-[16px] border border-line bg-side p-4 md:p-5">
        <h2 id={`${id}-p`} className="flex items-center gap-2"><LearnIcon name="steps" className="text-teal" />Practise mode</h2>
        <p className="text-muted">Go through the {steps.length} steps one at a time. Big buttons, easy to tap from the saddle.</p>
        {s.supported && (
          <label className="flex min-h-12 cursor-pointer items-center gap-3">
            <input type="checkbox" checked={aloud} onChange={(e) => setAloud(e.target.checked)} className="h-6 w-6 accent-[var(--color-teal)]" />
            <span className="font-semibold">Read each step aloud</span>
          </label>
        )}
        <Button variant="primary" className="w-full md:w-auto md:justify-self-start" onClick={() => setAt(0)}><LearnIcon name="play" />Start practising</Button>
      </section>
    );
  }

  const done = at >= steps.length;
  return (
    <section aria-labelledby={`${id}-h`} className="grid gap-4 rounded-[16px] border-2 border-teal bg-card p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${id}-h`} ref={heading} tabIndex={-1} className="text-[17px] text-muted">
          {done ? "Finished" : `Step ${at + 1} of ${steps.length}`}
        </h2>
        {s.supported && (
          <label className="flex min-h-12 cursor-pointer items-center gap-2 text-[15px]">
            <input type="checkbox" checked={aloud} onChange={(e) => setAloud(e.target.checked)} className="h-5 w-5 accent-[var(--color-teal)]" />
            Read aloud
          </label>
        )}
      </div>
      <div role="progressbar" aria-label="Steps done" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={Math.min(at, steps.length)}
        className="h-2 overflow-hidden rounded-full bg-soft">
        <div className="h-full bg-teal" style={{ width: `${(Math.min(at + 1, steps.length) / steps.length) * 100}%` }} />
      </div>
      <p aria-live="polite" className="min-h-[5.5rem] text-[24px] font-semibold leading-snug long-text md:text-[28px]">
        {done ? `You finished ${title}.` : steps[at]}
      </p>
      {done ? (
        <div className="grid gap-2 sm:flex">
          <Button variant="primary" className="min-h-16 w-full sm:w-auto" onClick={() => setAt(0)}><LearnIcon name="restart" />Practise again</Button>
          <Button className="min-h-16 w-full sm:w-auto" onClick={() => { stop(); setAt(null); }}>Close practise mode</Button>
        </div>
      ) : (
        <div className="grid grid-cols-[1fr_2fr] gap-2">
          <Button className="min-h-16 text-[18px]" disabled={at === 0} onClick={() => setAt(at - 1)} icon="chevronLeft">Back</Button>
          <Button variant="primary" className="min-h-16 text-[19px]" onClick={() => setAt(at + 1)}>
            {at === steps.length - 1 ? "Finish" : "Next step"}<LearnIcon name="play" size={18} />
          </Button>
        </div>
      )}
      {!done && s.supported && aloud && (
        <Button variant="ghost" size="sm" className="justify-self-start" onClick={() => speak(`Step ${at + 1}. ${steps[at]}`)}>
          <LearnIcon name="speaker" />Read this step again
        </Button>
      )}
    </section>
  );
}
