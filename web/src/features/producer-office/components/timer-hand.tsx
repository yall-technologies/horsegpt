"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatMs } from "@/lib/tools/runs";
import { Button } from "@core/ui/button";

const TICK_MS = 47;

/** A stopwatch run by hand. Stop hands the time over; space bar works when nobody is typing. */
export function HandTimer({ forWho, onStop }: { forWho: string | null; onStop: (time: string) => void }) {
  const [startAt, setStartAt] = useState<number | null>(null);
  const [ms, setMs] = useState(0);
  const button = useRef<HTMLDivElement>(null);
  const toggle = useCallback(() => {
    const now = Date.now(); // clock time, so it stays right if the screen locks
    if (startAt === null) { setStartAt(now); setMs(0); return; }
    setStartAt(null);
    setMs(now - startAt);
    onStop(formatMs(now - startAt));
  }, [startAt, onStop]);

  useEffect(() => {
    if (startAt === null) return;
    const t = setInterval(() => setMs(Date.now() - startAt), TICK_MS);
    return () => clearInterval(t);
  }, [startAt]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat) return;
      const el = e.target as HTMLElement | null;
      const ours = el && button.current?.contains(el);
      if (!ours && el?.closest("input, textarea, select, button, a, summary, [contenteditable]")) return;
      e.preventDefault();
      toggle();
    };
    // A focused button also clicks when space is let go; that would start the watch again.
    const onUp = (e: KeyboardEvent) => { if (e.code === "Space" && button.current?.contains(e.target as Node)) e.preventDefault(); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onUp);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("keyup", onUp); };
  }, [toggle]);

  return (
    <section aria-labelledby="ht-h" className="grid gap-2 rounded-[16px] border-2 border-teal bg-card p-4 text-center">
      <h2 id="ht-h" className="text-[19px]">Hand timer</h2>
      <p role="timer" className="text-[48px] font-bold leading-none num">{formatMs(ms)}</p>
      <div ref={button}>
        <Button variant={startAt === null ? "primary" : "gold"} className="min-h-24 w-full text-[28px]" onClick={toggle}>{startAt === null ? "Start" : "Stop"}</Button>
      </div>
      {forWho && <p className="text-[15.5px]"><span>Stop fills the time for</span> <strong>{forWho}</strong></p>}
      <p className="text-[15px] text-muted">Hand timed. A laser timer is more exact.</p>
    </section>
  );
}
