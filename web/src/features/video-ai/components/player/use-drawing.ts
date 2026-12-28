"use client";
import { useState } from "react";
import type { DrawTool, Stroke } from "../../domain/drawing";
import type { Phase } from "./zoom-frame";

const MOST_STROKES = 40, MOST_POINTS = 300, ANGLE_POINTS = 3;
/** A drag shorter than this share of the picture is a slip, not a mark. */
const SHORTEST = 0.01;
const longEnough = ([a, b]: [number, number][]) => Boolean(a && b && Math.hypot(a[0] - b[0], a[1] - b[1]) > SHORTEST);

/** The marks being drawn over the paused picture. */
export function useDrawing() {
  const [on, setOn] = useState(false);
  const [tool, setTool] = useState<DrawTool>("pen");
  const [state, setState] = useState<{ done: Stroke[]; live: Stroke | null }>({ done: [], live: null });

  const keep = (done: Stroke[], s: Stroke) => [...done, s].slice(0, MOST_STROKES);
  function draw(phase: Phase, p: [number, number]) {
    setState(({ done, live }) => {
      // An angle is three taps or drags; each one places the next point where the finger lifts.
      if (tool === "angle") {
        const had = live?.t === "angle" ? live.pts : [];
        const set = phase === "down" ? [...had, p] : had.length ? [...had.slice(0, -1), p] : had;
        const next: Stroke = { t: "angle", pts: set };
        return phase === "up" && set.length === ANGLE_POINTS ? { done: keep(done, next), live: null } : { done, live: next };
      }
      if (phase === "down") return { done, live: { t: tool, pts: [p, p] } };
      if (!live) return { done, live };
      const pts: [number, number][] = live.t !== "pen" ? [live.pts[0] ?? p, p] : live.pts.length < MOST_POINTS ? [...live.pts, p] : live.pts;
      const next = { t: live.t, pts };
      if (phase === "move") return { done, live: next };
      return { done: pts.length > 2 || longEnough(pts) ? keep(done, next) : done, live: null };
    });
  }
  const clear = () => setState({ done: [], live: null });
  return {
    on, tool, draw, strokes: state.done, shown: state.live ? [...state.done, state.live] : state.done,
    start: () => setOn(true),
    stop: () => { setOn(false); clear(); },
    undo: () => setState(({ done, live }) => (live ? { done, live: null } : { done: done.slice(0, -1), live: null })),
    pick: (t: DrawTool) => { setTool(t); setState((s) => ({ done: s.done, live: null })); },
  };
}
export type Sketch = ReturnType<typeof useDrawing>;
