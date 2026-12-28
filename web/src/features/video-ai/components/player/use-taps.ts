"use client";
import { useState } from "react";
import type { NPoint } from "../../domain/run-types";
import { SAME_PICTURE_MS, type PictureTools } from "./panel-kit";

/** Three taps on one paused picture. Moving the video or starting another measure starts over. */
export function useTaps<K extends string>(picture: PictureTools, count: number) {
  const [state, setState] = useState<{ kind: K | null; atMs: number; points: NPoint[] }>({ kind: null, atMs: 0, points: [] });
  function begin(kind: K) {
    setState({ kind, atMs: 0, points: [] });
    picture.pick((p, atMs) => setState((s) => {
      const same = s.points.length < count && Math.abs(s.atMs - atMs) < SAME_PICTURE_MS;
      return { kind: s.kind, atMs, points: same ? [...s.points, p] : [p] };
    }));
  }
  const reset = () => setState({ kind: null, atMs: 0, points: [] });
  return { ...state, begin, reset };
}
