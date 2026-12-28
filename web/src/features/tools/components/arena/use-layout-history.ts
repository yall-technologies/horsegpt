"use client";
import { useCallback, useReducer } from "react";
import type { Layout } from "../../domain/arena";

// The layout being edited, with undo and redo, one step at a time. Changes that share a tag (one drag, one box being
// typed in) count as one step.
const STEPS_KEPT = 100;
export type Change = (fn: (l: Layout) => Layout, tag?: string) => void;
type State = { past: Layout[]; now: Layout; future: Layout[]; tag: string | null };
type Act = { t: "change"; fn: (l: Layout) => Layout; tag: string | null } | { t: "undo" } | { t: "redo" } | { t: "end" };

function step(s: State, a: Act): State {
  if (a.t === "end") return s.tag === null ? s : { ...s, tag: null };
  if (a.t === "undo") {
    const back = s.past.at(-1);
    return back ? { past: s.past.slice(0, -1), now: back, future: [s.now, ...s.future], tag: null } : s;
  }
  if (a.t === "redo") {
    const [next, ...rest] = s.future;
    return next ? { past: [...s.past, s.now], now: next, future: rest, tag: null } : s;
  }
  const now = a.fn(s.now);
  if (now === s.now || JSON.stringify(now) === JSON.stringify(s.now)) return s;
  const same = a.tag !== null && a.tag === s.tag;
  return { past: same ? s.past : [...s.past, s.now].slice(-STEPS_KEPT), now, future: [], tag: a.tag };
}

export function useLayoutHistory(initial: Layout) {
  const [s, send] = useReducer(step, { past: [], now: initial, future: [], tag: null });
  const change: Change = useCallback((fn, tag) => send({ t: "change", fn, tag: tag ?? null }), []);
  return {
    layout: s.now, change,
    undo: useCallback(() => send({ t: "undo" }), []), redo: useCallback(() => send({ t: "redo" }), []),
    endStep: useCallback(() => send({ t: "end" }), []),
    canUndo: s.past.length > 0, canRedo: s.future.length > 0,
  };
}
