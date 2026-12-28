"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { NPoint } from "../../domain/run-types";
import { DRAW_WIDTH, INK } from "./drawing-layer";

/** Taps this far apart in time are on different pictures. */
export const SAME_PICTURE_MS = 50;

/** What an open panel can do with the picture. */
export type PictureTools = {
  atMs: number; aspect: number; mirror: boolean;
  /** A group over the picture to draw into. */
  layer: SVGGElement | null;
  picking: boolean;
  /** Pauses and hands every tap on the picture to onTap, with the moment it was made on. */
  pick: (onTap: (p: NPoint, atMs: number) => void) => void;
  stop: () => void;
  seek: (ms: number) => void;
};

/** Saves one change, then reloads the page's numbers. */
export function useSave() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  async function save(change: () => Promise<{ ok: true } | { ok: false; error: string }>, words: string): Promise<boolean> {
    setBusy(true); setError(null); setDone(null);
    try {
      const r = await change();
      if (!r.ok) { setError(r.error); return false; }
      setDone(words);
      router.refresh();
      return true;
    } catch {
      setError("That didn't save. Check your signal and try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, done, save };
}

export function SaveNote({ busy, error, done }: { busy: boolean; error: string | null; done: string | null }) {
  return (
    <>
      <p aria-live="polite" className="text-[15px]">{busy ? "Saving…" : done}</p>
      {error && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">{error}</p>}
    </>
  );
}

const DOT = 9, DOT_WIDTH = 5, BONE_WIDTH = 4;
/** Dots and lines over the picture. */
export function Marks({ aspect, points, lines = [] }: { aspect: number; points: NPoint[]; lines?: [NPoint, NPoint][] }) {
  const h = DRAW_WIDTH / aspect;
  return (
    <g stroke={INK} fill="none">
      {lines.map(([a, b], i) => <line key={i} x1={a.x * DRAW_WIDTH} y1={a.y * h} x2={b.x * DRAW_WIDTH} y2={b.y * h} strokeWidth={BONE_WIDTH} />)}
      {points.map((p, i) => <circle key={i} cx={p.x * DRAW_WIDTH} cy={p.y * h} r={DOT} strokeWidth={DOT_WIDTH} />)}
    </g>
  );
}
