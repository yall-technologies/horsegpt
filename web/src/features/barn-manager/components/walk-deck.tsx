"use client";
import { useRef, useState, type ReactNode } from "react";
import { Badge, Button } from "@core/ui";

type Stop = { id: string; name: string; place: string; left: number };

/** One stall at a time with big Back and Next buttons, so it works while you walk. */
export function WalkDeck({ stops, children }: { stops: readonly Stop[]; children: ReactNode[] }) {
  const [at, setAt] = useState(0);
  const head = useRef<HTMLHeadingElement>(null);
  const stop = stops[at];
  const go = (to: number) => { setAt(to); requestAnimationFrame(() => head.current?.focus()); };
  if (!stop) return null;
  return (
    <div className="mx-auto grid max-w-xl gap-4">
      <p className="num text-muted">{at + 1} of {stops.length}</p>
      <section aria-label={stop.name} className="grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-5">
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1"><h2 ref={head} tabIndex={-1} className="long-text text-[26px] outline-none">{stop.name}</h2><p className="text-muted">{stop.place}</p></div>
          {stop.left === 0 && <Badge tone="ok">All done</Badge>}
        </div>
        {children[at]}
      </section>
      <div className="grid grid-cols-2 gap-3">
        <Button icon="chevronLeft" disabled={at === 0} onClick={() => go(at - 1)}>Back</Button>
        <Button variant="primary" disabled={at === stops.length - 1} onClick={() => go(at + 1)}>Next stall</Button>
      </div>
      {at === stops.length - 1 && <p role="status" className="text-center text-muted">That was the last one.</p>}
    </div>
  );
}
