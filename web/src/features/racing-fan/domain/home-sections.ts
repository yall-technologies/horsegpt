import { HOUR_MS, SOON_HOURS, SOON_SHOWN } from "../config/limits.ts";
import { phaseOf, type Race } from "./race.ts";
// Which list on the home screen each race belongs to. A race is listed once.
export type HomeSections = { soon: Race[]; followed: Race[]; coming: Race[]; waiting: Race[]; results: Race[] };

const soonestFirst = (a: Race, b: Race) => a.race_date.localeCompare(b.race_date)
  || (a.starts_at ? Date.parse(a.starts_at) : Infinity) - (b.starts_at ? Date.parse(b.starts_at) : Infinity) || a.track.localeCompare(b.track) || a.race_no - b.race_no;

export function homeSections(races: Race[], followedIds: Set<string>, lock: number, now: number): HomeSections {
  const sorted = [...races].sort(soonestFirst), used = new Set<string>();
  const take = (ok: (r: Race) => boolean, most = Infinity) => {
    const out = sorted.filter((r) => !used.has(r.id) && ok(r)).slice(0, most);
    out.forEach((r) => used.add(r.id));
    return out;
  };
  const open = (r: Race) => phaseOf(r, lock, now) === "open";
  const inSoon = (r: Race) => {
    if (!open(r) || !r.starts_at) return false;
    const ahead = Date.parse(r.starts_at) - now;
    return ahead > 0 && ahead <= SOON_HOURS * HOUR_MS;
  };
  const soon = take(inSoon, SOON_SHOWN);
  const followed = take((r) => followedIds.has(r.id));
  const coming = take(open);
  const waiting = take((r) => phaseOf(r, lock, now) === "off");
  const results = take((r) => r.status === "official").reverse();
  return { soon, followed, coming, waiting, results };
}
