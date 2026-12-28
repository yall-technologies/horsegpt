// Heart rate through one ride: a reading of the numbers a strap or file gave. Not a medical measure.

export type Beat = { t: number; bpm: number };
/** Effort zones as shares of the highest reading seen on the horse. */
const ZONES: readonly { label: string; from: number }[] = [
  { label: "Very easy", from: 0 }, { label: "Easy", from: 0.6 }, { label: "Steady", from: 0.7 }, { label: "Hard", from: 0.8 }, { label: "Near the highest", from: 0.9 },
];
const BPM_MIN = 15;
const BPM_MAX = 300;
/** A longer silence than this is a dropped strap: it counts toward no zone. */
const GAP_MS = 30_000;

/** Reads saved samples: [time ms, beats a minute] pairs (or {t, bpm}). Anything else is skipped. */
export function readBeats(v: unknown): Beat[] {
  if (!Array.isArray(v)) return [];
  const out: Beat[] = [];
  for (const s of v) {
    const pair = Array.isArray(s) ? s : s && typeof s === "object" ? [(s as Beat).t, (s as Beat).bpm] : [];
    const t = Number(pair[0]), bpm = Number(pair[1]);
    if (Number.isFinite(t) && bpm >= BPM_MIN && bpm <= BPM_MAX) out.push({ t, bpm });
  }
  return out.sort((a, b) => a.t - b.t);
}

export type Zone = { label: string; fromPct: number; toPct: number | null; ms: number };

export function heartZones(beats: readonly Beat[], highest: number): Zone[] {
  const zones: Zone[] = ZONES.map((z, i) => {
    const next = ZONES[i + 1];
    return { label: z.label, fromPct: Math.round(z.from * 100), toPct: next ? Math.round(next.from * 100) : null, ms: 0 };
  });
  for (let i = 1; i < beats.length; i++) {
    const a = beats[i - 1], b = beats[i];
    if (!a || !b || b.t - a.t > GAP_MS) continue;
    const share = highest > 0 ? a.bpm / highest : 0;
    const zone = zones[ZONES.reduce((n, z, j) => (share >= z.from ? j : n), 0)];
    if (zone) zone.ms += b.t - a.t;
  }
  return zones;
}
