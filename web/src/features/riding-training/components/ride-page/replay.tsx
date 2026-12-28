"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@core/ui/button";
import { MS_PER_SECOND } from "@core/config/units";
import { RouteSvg } from "../ride/route-svg";
import { clock, speedWords, type Pt, type Units } from "../../domain/ride-core";
import { atMs, REPLAY_FAST, REPLAY_SPEEDS } from "../../domain/replay";
import { useMoment } from "./moment";

const GAIT_WORD = { stand: "Standing still", walk: "Walk", trot: "Trot", canter: "Canter", gallop: "Gallop" } as const;

/** The route drawing with a dot you can play or drag through the ride. Nothing moves until Play is pressed. */
export function Replay({ pts, startMs, label, units }: { pts: Pt[]; startMs: number; label: string; units: Units }) {
  const { ms, setMs } = useMoment();
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(REPLAY_FAST);
  const at = useRef(0);
  // Off the moment the rider pauses or drags: a frame already on its way must not move the place they picked.
  const going = useRef(false);
  const id = useId();
  // Times count from the ride's start; a hidden start zone can make the line begin later.
  const lead = (pts[0]?.[2] ?? startMs) - startMs;
  const end = (pts[pts.length - 1]?.[2] ?? startMs) - startMs;
  const now = atMs(pts, ms - lead);
  useEffect(() => { at.current = ms; }, [ms]);
  useEffect(() => {
    if (!playing) return;
    going.current = true;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(t: number) {
      if (!going.current) return;
      const next = Math.min(end, at.current + Math.max(0, t - last) * speed);
      last = t;
      at.current = next;
      setMs(next);
      if (next >= end) setPlaying(false); else frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, end, setMs]);
  const stop = () => { going.current = false; setPlaying(false); };
  const words = now ? `${clock(ms)} of ${clock(end)}, ${speedWords(now.mps, units)}, ${GAIT_WORD[now.gait]}` : "";
  return (
    <div className="grid gap-3">
      <RouteSvg coords={pts} label={label} dot={now && (playing || ms > 0) ? now.at : undefined} />
      {end > 0 && (
        <>
          <label htmlFor={id} className="text-[15px] font-semibold">Moment in the ride</label>
          <input id={id} type="range" min={0} max={Math.ceil(end / MS_PER_SECOND)} step={1} value={Math.round(ms / MS_PER_SECOND)} aria-valuetext={words}
            onChange={(e) => { stop(); setMs(Math.min(end, Number(e.target.value) * MS_PER_SECOND)); }} className="h-12 w-full accent-teal" />
          <p className="num font-semibold" aria-live={playing ? "off" : "polite"}>{words}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => { if (playing) { stop(); return; } if (ms >= end) setMs(0); setPlaying(true); }}>{playing ? "Pause replay" : "Play replay"}</Button>
            <div role="group" aria-label="Replay speed" className="flex gap-2">
              {REPLAY_SPEEDS.map((s) => (
                <Button key={s} size="sm" variant={speed === s ? "primary" : "secondary"} aria-pressed={speed === s} onClick={() => setSpeed(s)}>{s}x</Button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
