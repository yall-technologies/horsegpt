import type { MarkPart, RunMark } from "./run-types.ts";
// The math for playing two runs side by side: which moments line up, where each video should be, and the gap
// between the runs. Pure, unit-tested. An "anchor" is the moment (ms in its own video) that lines up with the other.

export const DRIFT_LIMIT_MS = 40;
/** How much is shown before the moment the runs are lined up on. */
export const SYNC_LEAD_MS = 1500;
const PART_ORDER: MarkPart[] = ["leg", "nose", "hip"];
const TURN_SPOT = /^b([1-9])(_in|_out)?$/;

export type SyncRun = { start_ms: number | null; finish_ms: number | null; marks: RunMark[] };
export type Anchors = { a: number; b: number };
export type SharedMark = { spot: string; aMs: number; bMs: number };

/** Turn moments both runs have, marked by the same part of the horse or rider. In the order of the first run. */
export function sharedTurns(a: RunMark[], b: RunMark[]): SharedMark[] {
  const out: SharedMark[] = [];
  const spots = [...new Set(a.map((m) => m.spot).filter((s) => TURN_SPOT.test(s)))];
  for (const spot of spots) {
    for (const part of PART_ORDER) {
      const am = a.find((m) => m.spot === spot && m.part === part), bm = b.find((m) => m.spot === spot && m.part === part);
      if (!am || !bm) continue;
      out.push({ spot, aMs: am.at_ms, bMs: bm.at_ms });
      break;
    }
  }
  return out.sort((x, y) => x.aMs - y.aMs);
}

/** Where the runs can be lined up without setting it by hand: the start line, then each shared turn moment. */
export function syncChoices(a: SyncRun, b: SyncRun): SharedMark[] {
  const start = a.start_ms !== null && b.start_ms !== null ? [{ spot: "start", aMs: a.start_ms, bMs: b.start_ms }] : [];
  return [...start, ...sharedTurns(a.marks, b.marks)];
}

/** The run time covered by both videos together, where 0 is the lined-up moment. */
export function timeline(anchors: Anchors, durA: number, durB: number): { from: number; to: number } {
  return { from: -Math.max(anchors.a, anchors.b), to: Math.max(durA - anchors.a, durB - anchors.b) };
}

/** Where one video should be at run time t. Before its first or after its last picture it holds there. */
export function sideAt(t: number, anchor: number, duration: number): { ms: number; inside: boolean } {
  const want = anchor + t;
  return { ms: Math.min(Math.max(want, 0), duration), inside: want >= 0 && want < duration };
}

export const drifted = (actualMs: number, wantMs: number) => Math.abs(actualMs - wantMs) > DRIFT_LIMIT_MS;

/** The clock to show: from the first run's start line when it has one, otherwise from the lined-up moment. */
export const runClockMs = (t: number, anchorA: number, startA: number | null) => (startA === null ? t : anchorA + t - startA);

export type Gap = { spot: string; aMs: number; bMs: number; diffMs: number; shownFrom: number };
/** The time from each start line to each mark both runs have. diffMs above 0 means the first run took longer. */
export function gaps(a: SyncRun, b: SyncRun, anchors: Anchors): Gap[] {
  const as = a.start_ms, bs = b.start_ms;
  if (as === null || bs === null) return [];
  const marks = sharedTurns(a.marks, b.marks);
  if (a.finish_ms !== null && b.finish_ms !== null) marks.push({ spot: "finish", aMs: a.finish_ms, bMs: b.finish_ms });
  return marks.map((m) => ({
    spot: m.spot, aMs: m.aMs - as, bMs: m.bMs - bs, diffMs: (m.aMs - as) - (m.bMs - bs),
    shownFrom: Math.max(m.aMs - anchors.a, m.bMs - anchors.b),
  }));
}

/** Only the marks both runs have already reached on screen. */
export const gapsSoFar = (all: Gap[], t: number) => all.filter((g) => t >= g.shownFrom);
