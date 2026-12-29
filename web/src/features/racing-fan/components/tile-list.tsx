import type { Race } from "../domain/race";
import { RaceTile, type TileFacts } from "./race-tile";

/** Race tiles in a grid. */
export function TileList({ races, picked, notes, facts }: { races: Race[]; picked: Set<string>; notes?: Map<string, string>; facts: TileFacts }) {
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {races.map((r) => <li key={r.id} className="min-w-0"><RaceTile race={r} picked={picked.has(r.id)} note={notes?.get(r.id)} facts={facts} /></li>)}
    </ul>
  );
}
