"use client";
import { useRef, useState, type RefObject } from "react";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";

type Side = { url: string; label: string; start: number };

function Run({ side: s, at, bare, onEnded }: { side: Side; at: RefObject<HTMLVideoElement | null>; bare: boolean; onEnded: () => void }) {
  return <figure className="grid gap-1"><video ref={at} src={`${s.url}#t=${s.start}`} controls={!bare} playsInline muted={bare} preload="metadata" onEnded={onEnded} aria-label={s.label} className="aspect-[3/4] w-full rounded-[12px] bg-ink object-contain" /><figcaption className="text-[14.5px] text-muted">{s.label}</figcaption></figure>;
}

/** Two runs in one post: next to each other and started together, or one after the other. */
export function TwoRuns({ first, second, how }: { first: Side; second: Side; how: "side" | "after" }) {
  const a = useRef<HTMLVideoElement>(null), b = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  const side = how === "side";
  const reset = () => { if (a.current) a.current.currentTime = first.start; if (b.current) b.current.currentTime = second.start; };
  const play = () => {
    if (on) { a.current?.pause(); b.current?.pause(); return setOn(false); }
    if (a.current?.ended || b.current?.ended) reset();
    void a.current?.play().catch(() => undefined);
    if (side) void b.current?.play().catch(() => undefined);
    setOn(true);
  };
  const over = () => setOn(side && !(a.current?.ended && b.current?.ended));
  const next = () => { if (side) over(); else void b.current?.play().catch(() => undefined); };
  return (
    <div className="grid gap-2">
      <div className={cx("grid gap-2", side ? "grid-cols-2" : "grid-cols-1")}><Run side={first} at={a} bare={side} onEnded={next} /><Run side={second} at={b} bare={side} onEnded={over} /></div>
      <Button size="sm" icon={on ? "pause" : "play"} onClick={play} className="justify-self-start">{on ? "Stop" : side ? "Start both together" : "Play both"}</Button>
    </div>
  );
}
