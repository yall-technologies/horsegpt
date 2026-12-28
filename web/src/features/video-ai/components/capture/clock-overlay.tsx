"use client";
import type { MouseEvent, ReactNode } from "react";
import { need } from "@core/data/need";
import { carry, frontPoint, type Frame, type Track } from "../../domain/run-clock";
import type { BarM, LineM, NPt, Result, Step } from "../run-clock-core";

/** The drawing's own width. A line is drawn this many times its length past each end, so it reaches the edges. */
const W = 1000, PAST_ENDS = 4;
/** Marks show only near the moment they belong to, in seconds. */
const LINE_NEAR_S = 2.5, NOSE_NEAR_S = 0.5, TURN_NEAR_S = 0.7;

export type ReadVideo = { frames: Frame[]; w: number; h: number; skipped: number; tr: Track | null };
type Props = { read: ReadVideo; step: Step; i: number; aspect: number; start: LineM | null; finish: LineM | null; barrels: BarM[]; bIndex: number; result: Result | null; onTap: (e: MouseEvent<SVGSVGElement>) => void };

/** What is drawn on the frame being shown: the line marks (or, once timed, the line carried to this frame) and the nose. */
export function ClockOverlay({ read: d, step, i, aspect, start, finish, barrels, bIndex, result, onTap }: Props) {
  const tAt = (k: number) => d.frames[k]?.t ?? 0;
  const lineFor = step === "start" ? start : step === "finish" ? finish : null;
  const items: ReactNode[] = [];
  const H = W / aspect;
  const dot = (p: NPt, key: string, color: string) => <circle key={key} cx={p.x * W} cy={p.y * H} r={10} fill="none" stroke={color} strokeWidth={4} />;
  const line = (a: NPt, b: NPt, key: string, color: string) => {
    const dx = b.x - a.x, dy = b.y - a.y;
    return <line key={key} x1={(a.x - dx * PAST_ENDS) * W} y1={(a.y - dy * PAST_ENDS) * H} x2={(b.x + dx * PAST_ENDS) * W} y2={(b.y + dy * PAST_ENDS) * H} stroke={color} strokeWidth={3} strokeDasharray="14 8" />;
  };
  if (step === "done" && d.tr && result) {
    for (const [m, key] of [[start, "s"], [finish, "f"]] as const) {
      if (!m || m.pts.length < 2) continue;
      const lo = Math.min(m.frame, i), hi = Math.max(m.frame, i);
      if (Math.abs(tAt(i) - tAt(m.frame)) > LINE_NEAR_S) continue; // only near where it was marked
      const A = carry(d.tr.motions, m.frame, { x: need(m.pts[0], "m.pts[0]").x * d.w, y: need(m.pts[0], "m.pts[0]").y * d.h }, lo, hi).get(i)!;
      const B = carry(d.tr.motions, m.frame, { x: need(m.pts[1], "m.pts[1]").x * d.w, y: need(m.pts[1], "m.pts[1]").y * d.h }, lo, hi).get(i)!;
      items.push(line({ x: A.x / d.w, y: A.y / d.h }, { x: B.x / d.w, y: B.y / d.h }, key, "#f5c542"));
      const c = key === "s" ? result.start : result.finish;
      const blob = d.tr.blobs[i];
      if (blob && c.dir && Math.abs(tAt(i) - c.t) < NOSE_NEAR_S) {
        const n = frontPoint(blob, d.w, c.dir);
        items.push(dot({ x: n.x / d.w, y: n.y / d.h }, key + "n", "#3ad6ff"));
      }
    }
    barrels.forEach((b, k) => {
      const r = result.barrels[k];
      if (!b || !r || !r.found || !d.tr) return;
      if (tAt(i) < r.entrance!.t - TURN_NEAR_S || tAt(i) > r.exit!.t + TURN_NEAR_S) return; // only around the turn
      const lo = Math.min(b.frame, i), hi = Math.max(b.frame, i);
      const P = carry(d.tr.motions, b.frame, { x: b.p.x * d.w, y: b.p.y * d.h }, lo, hi).get(i);
      if (P) items.push(<line key={"bl" + k} x1={(P.x / d.w) * W} y1={0} x2={(P.x / d.w) * W} y2={H} stroke="#ff6b6b" strokeWidth={3} strokeDasharray="14 8" />);
    });
  } else if (lineFor) {
    if (lineFor.frame === i) {
      lineFor.pts.forEach((p, k) => items.push(dot(p, "p" + k, "#f5c542")));
      if (lineFor.pts.length === 2) items.push(line(need(lineFor.pts[0], "lineFor.pts[0]"), need(lineFor.pts[1], "lineFor.pts[1]"), "l", "#f5c542"));
    }
  } else if (bIndex >= 0) {
    const b = barrels[bIndex];
    if (b && b.frame === i) items.push(dot(b.p, "b", "#ff6b6b"));
  }
  return <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full touch-manipulation" onClick={onTap} role="img" aria-label="Video frame: tap to mark">{items}</svg>;
}
