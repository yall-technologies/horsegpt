"use client";
import { useEffect, useRef, useState, type RefObject, type SyntheticEvent } from "react";
import { followPicture, keepInStep, stayQuiet } from "@/components/social/clip-sound";
import type { Clip } from "@/lib/social-more";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";

type Side = { url: string; label: string; clip?: Clip; sound?: string | null };
const startOf = (s: Side) => s.clip?.start ?? 0;
const finished = (v: HTMLVideoElement | null, s: Side) => Boolean(v && (v.ended || (s.clip?.end && v.currentTime >= s.clip.end)));

/** One run, played the way its poster set it. Next to another it is quiet: two sounds at once help nobody. */
function Run({ side: s, at, bare, onDone }: { side: Side; at: RefObject<HTMLVideoElement | null>; bare: boolean; onDone: () => void }) {
  const voice = useRef<HTMLAudioElement>(null), start = startOf(s), speed = s.clip?.speed ?? 1, sound = bare ? null : s.sound;
  useEffect(() => { if (at.current) stayQuiet(at.current, s.clip?.muted); }, [at, s.clip?.muted]);
  const onPlay = (e: SyntheticEvent<HTMLVideoElement>) => { const v = e.currentTarget; v.playbackRate = speed; if (v.currentTime < start || finished(v, s)) v.currentTime = start; followPicture(v, voice.current, start, true); };
  const onTime = () => { const v = at.current; if (!v) return; keepInStep(v, voice.current, start); if (!v.paused && !v.ended && finished(v, s)) { v.pause(); onDone(); } };
  return (
    <figure className="grid gap-1">
      <video ref={at} src={`${s.url}#t=${start}`} controls={!bare} playsInline muted={bare || s.clip?.muted} preload="metadata" onPlay={onPlay} onPause={() => followPicture(at.current, voice.current, start, false)} onSeeked={() => followPicture(at.current, voice.current, start, !at.current?.paused)}
        onTimeUpdate={onTime} onEnded={onDone} onVolumeChange={(e) => stayQuiet(e.currentTarget, s.clip?.muted)} aria-label={s.label} className="aspect-[3/4] w-full rounded-[12px] bg-ink object-contain" />
      {sound && <audio ref={voice} src={sound} preload="metadata" />}
      <figcaption className="text-[14.5px] text-muted">{s.label}</figcaption>
    </figure>
  );
}

/** Two runs in one post: next to each other and started together, or one after the other. */
export function TwoRuns({ first, second, how }: { first: Side; second: Side; how: "side" | "after" }) {
  const a = useRef<HTMLVideoElement>(null), b = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  const side = how === "side";
  const reset = () => { if (a.current) a.current.currentTime = startOf(first); if (b.current) b.current.currentTime = startOf(second); };
  const play = () => {
    if (on) { a.current?.pause(); b.current?.pause(); return setOn(false); }
    if (finished(a.current, first) || finished(b.current, second)) reset();
    void a.current?.play().catch(() => undefined);
    if (side) void b.current?.play().catch(() => undefined);
    setOn(true);
  };
  const over = () => setOn(side && !(finished(a.current, first) && finished(b.current, second)));
  const next = () => { if (side) over(); else void b.current?.play().catch(() => undefined); };
  return (
    <div className="grid gap-2">
      <div className={cx("grid gap-2", side ? "grid-cols-2" : "grid-cols-1")}><Run side={first} at={a} bare={side} onDone={next} /><Run side={second} at={b} bare={side} onDone={over} /></div>
      <Button size="sm" icon={on ? "pause" : "play"} onClick={play} className="justify-self-start">{on ? "Stop" : side ? "Start both together" : "Play both"}</Button>
    </div>
  );
}
