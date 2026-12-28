import { legParts, type Tracked } from "./tracker-state.ts";
import { packTrack } from "./pack-track.ts";
import type { SentLeg, TrackedRide } from "./tracked-form.ts";

/** What fits in one save. A ride of a few hours goes whole; a longer one is thinned. */
const MOST_POINTS = 15_000;
const MOST_BEATS = 5000;
/** A change of horse sooner than this was a wrong tap. */
const SHORTEST_MS = 5000;

export const averageAccuracy = (r: Pick<Tracked, "accSum" | "accN">) => (r.accN ? r.accSum / r.accN : null);
export const packedTrack = (r: Pick<Tracked, "pts" | "breaks">) => packTrack(r.pts, r.breaks, MOST_POINTS);

/** The parts worth saving, in order. There is always at least one. */
export function ridesToSave(r: Tracked): SentLeg[] {
  const every = Math.max(1, Math.ceil(r.beats.length / MOST_BEATS));
  const parts = legParts({ ...r, ...packedTrack(r), beats: r.beats.filter((_, i) => i % every === 0) })
    .map((p) => ({ horses: p.horses, activeMs: p.activeMs, points: p.pts, breaks: p.breaks, beats: p.beats }));
  const real = parts.filter((p) => p.activeMs >= SHORTEST_MS);
  return real.length ? real : parts.slice(0, 1);
}

export const toSend = (r: Tracked, legs: SentLeg[]): TrackedRide => ({ clientRef: r.clientRef, routeId: r.routeId, accuracyM: averageAccuracy(r), legs });
