import { createHash } from "node:crypto";

// A published run has no number of its own here. What names it is its source, show, rider, horse, class, round and time.
// The address carries those words; the tables keep a fingerprint of them.
export type RunName = { src: string; event_ref: string; rider: string; horse: string; class_name: string; go_round: string; time: string };
type Named = {
  event_src?: string | null; event_ref?: string | null; rider: string | null; rider_ref: string | null; horse: string | null; horse_ref: string | null;
  class_name: string | null; go_round: string | null; time_sec: number | null;
};
const SOURCES = new Set(["equine", "barrel", "prca"]);
const PART_MAX = 200;
const DECIMALS = 3;
const low = (v: string | null | undefined) => (v ?? "").trim().toLowerCase().slice(0, PART_MAX);
const partsOf = (n: RunName) => [n.src, n.event_ref, n.rider, n.horse, n.class_name, n.go_round, n.time];

/** Null when the line doesn't name its show, or neither rider nor horse. Lines on a show's own page get the show from the caller. */
export function runName(l: Named, show?: { src: string; ref: string }): RunName | null {
  const src = show?.src ?? l.event_src;
  const event_ref = show?.ref ?? l.event_ref;
  const [rider, horse] = [low(l.rider_ref ?? l.rider), low(l.horse_ref ?? l.horse)];
  if (!src || !event_ref || (!rider && !horse)) return null;
  return { src, event_ref: event_ref.trim(), rider, horse, class_name: low(l.class_name), go_round: low(l.go_round), time: l.time_sec ? l.time_sec.toFixed(DECIMALS) : "" };
}

export const runKey = (n: RunName) => createHash("sha256").update(JSON.stringify(partsOf(n))).digest("hex");
export const runHref = (n: RunName) => `/results/run/${Buffer.from(JSON.stringify(partsOf(n))).toString("base64url")}`;

/** Reads the address back, or null when it isn't one of ours. */
export function readRunName(token: string): RunName | null {
  try {
    const p: unknown = JSON.parse(Buffer.from(token, "base64url").toString("utf8"));
    if (!Array.isArray(p) || p.length !== partsOf({} as RunName).length || !p.every((x) => typeof x === "string" && x.length <= PART_MAX)) return null;
    const [src, event_ref, rider, horse, class_name, go_round, time] = p as [string, string, string, string, string, string, string];
    return SOURCES.has(src) && event_ref ? { src, event_ref, rider, horse, class_name, go_round, time } : null;
  } catch {
    return null;
  }
}
