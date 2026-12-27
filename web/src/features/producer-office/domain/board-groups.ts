// The big screen: who is up, and the leaders of each division. No imports: tests load it.
export type BoardRow = {
  slot: string; draw_position: number | null; rider_name: string | null; horse_name: string | null; division: string | null; place: number | null;
  place_label: string | null; time_seconds: number | null; time_text: string | null; no_time_code: string | null; time_to_beat: number | null;
};
export type Cutoff = { division: string; starts_at_seconds: number };
export type Leader = { key: string; place: string; rider: string; horse: string; mark: string };
export type Board = { up: BoardRow | null; onDeck: BoardRow | null; inTheHole: BoardRow | null; divisions: { name: string; leaders: Leader[] }[]; timeToBeat: number | null };

const PER_SECOND = 1000;
const DECIMALS = 3;
const ms = (s: number) => Math.round(s * PER_SECOND);

/**
 * Timed classes rank the low time first; scored classes the high score first. Divisions come from the saved placings
 * when every run has one, else from where each time falls against the cut-offs.
 */
export function boardFrom(rows: BoardRow[], opts: { places: number; cutoffs: Cutoff[]; scores: Map<number, number> }): Board {
  const at = (slot: string) => rows.find((r) => r.slot === slot) ?? null;
  const ran = rows.filter((r) => r.slot === "result" && !r.no_time_code);
  const scoreOf = (r: BoardRow) => (r.draw_position == null ? undefined : opts.scores.get(r.draw_position));
  const marked = ran.filter((r) => r.time_seconds != null || scoreOf(r) != null);
  const rank = (a: BoardRow, b: BoardRow) =>
    a.time_seconds != null && b.time_seconds != null ? a.time_seconds - b.time_seconds : (scoreOf(b) ?? 0) - (scoreOf(a) ?? 0);
  const cuts = [...opts.cutoffs].sort((a, b) => a.starts_at_seconds - b.starts_at_seconds);
  const placed = marked.every((r) => r.division);
  const divisionOf = (r: BoardRow) => {
    if (placed) return r.division ?? "";
    const t = r.time_seconds;
    if (t == null) return "";
    return cuts.filter((c) => ms(c.starts_at_seconds) <= ms(t)).at(-1)?.division ?? "";
  };
  const names = [...new Set(marked.map(divisionOf))].sort();
  // the same time or score is a tie: both show the better place
  const placeIn = (list: BoardRow[], r: BoardRow) => {
    const place = list.findIndex((x) => rank(x, r) === 0) + 1;
    return list.filter((x) => rank(x, r) === 0).length > 1 ? `T-${place}` : String(place);
  };
  const divisions = names.map((name) => ({
    name,
    leaders: marked.filter((r) => divisionOf(r) === name).sort(rank).map((r, i, list) => ({
      key: `${r.draw_position}-${r.rider_name}-${i}`,
      place: placed && r.place_label ? r.place_label : placeIn(list, r),
      rider: r.rider_name ?? "Rider",
      horse: r.horse_name ?? "Horse",
      mark: r.time_seconds != null ? r.time_seconds.toFixed(DECIMALS) : String(scoreOf(r)),
    })).slice(0, opts.places),
  }));
  return { up: at("up_now"), onDeck: at("on_deck"), inTheHole: at("in_the_hole"), divisions, timeToBeat: rows.find((r) => r.time_to_beat != null)?.time_to_beat ?? null };
}
