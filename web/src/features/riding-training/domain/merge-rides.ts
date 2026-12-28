import { shownGaits } from "./gait-edit.ts";
import type { Gaits, Pt } from "./track-math.ts";

export type Mergeable = {
  source: string; on_date: string; animal_id: string | null; minutes: number | null; distance_m: number | null; max_speed_mps: number | null;
  climb_m: number | null; notes: string | null; how_it_went: number | null; started_at: string | null;
  gaits: Gaits | null; gait_edit: Gaits | null; route: { coordinates: Pt[] } | null;
};

const span = (r: Mergeable) => {
  const c = r.route?.coordinates ?? [];
  return { from: c[0]?.[2] ?? 0, to: c[c.length - 1]?.[2] ?? 0 };
};

/** Why the two can't be one ride, or null when they can. */
export function mergeBlock(a: Mergeable, b: Mergeable): string | null {
  if (a.source === "manual" || b.source === "manual" || !a.route?.coordinates.length || !b.route?.coordinates.length) return "Only two GPS rides with routes can be merged.";
  if (a.on_date !== b.on_date) return "Those two rides are from different days.";
  if (a.animal_id !== b.animal_id) return "Those two rides are on different horses. Move one to the right horse first.";
  const x = span(a), y = span(b);
  if (x.from <= y.to && y.from <= x.to) return "Those two rides overlap in time, so they can't be one ride.";
  return null;
}

const sum = (a: number | null, b: number | null) => (a === null && b === null ? null : (a ?? 0) + (b ?? 0));
const addGaits = (a: Gaits | null, b: Gaits | null): Gaits | null => (!a && !b ? null : {
  walk_s: (a?.walk_s ?? 0) + (b?.walk_s ?? 0), trot_s: (a?.trot_s ?? 0) + (b?.trot_s ?? 0), canter_s: (a?.canter_s ?? 0) + (b?.canter_s ?? 0),
  gallop_s: (a?.gallop_s ?? 0) + (b?.gallop_s ?? 0), stand_s: (a?.stand_s ?? 0) + (b?.stand_s ?? 0),
});

/** The one ride made of two. "keep" is the ride that stays; the line runs in time order. */
export function mergeRides(keep: Mergeable, other: Mergeable) {
  const [first, second] = span(keep).from <= span(other).from ? [keep, other] : [other, keep];
  const gaits = addGaits(first.gaits, second.gaits);
  const distance_m = sum(first.distance_m, second.distance_m);
  const moving = gaits ? gaits.walk_s + gaits.trot_s + gaits.canter_s + gaits.gallop_s : 0;
  return {
    minutes: sum(first.minutes, second.minutes), distance_m, gaits,
    gait_edit: keep.gait_edit || other.gait_edit ? addGaits(shownGaits(first), shownGaits(second)) : null,
    avg_speed_mps: distance_m !== null && moving > 0 ? Math.round((distance_m / moving) * 100) / 100 : null,
    max_speed_mps: first.max_speed_mps === null && second.max_speed_mps === null ? null : Math.max(first.max_speed_mps ?? 0, second.max_speed_mps ?? 0),
    climb_m: sum(first.climb_m, second.climb_m),
    notes: [first.notes, second.notes].filter(Boolean).join("\n\n") || null,
    how_it_went: keep.how_it_went ?? other.how_it_went,
    started_at: first.started_at ?? new Date(span(first).from).toISOString(),
    points: [...(first.route?.coordinates ?? []), ...(second.route?.coordinates ?? [])],
  };
}
