// Which parts of a pick came in, to tick them on screen. The points themselves are worked out once, in the database (race_score_card).
export type Pick = { win?: string | null; place?: string | null; show?: string | null; exactaFirst?: string | null; exactaSecond?: string | null };
/** Entry id to finish place. Two horses may share a place. */
export type Finish = Record<string, number>;
export type Hits = { win: boolean; place: boolean; show: boolean; exacta: boolean };

const PLACE = 2, SHOW = 3;
const at = (f: Finish, id?: string | null) => (id ? f[id] ?? Infinity : Infinity);

export function hitsOf(p: Pick, f: Finish): Hits {
  return {
    win: at(f, p.win) === 1,
    place: at(f, p.place) <= PLACE,
    show: at(f, p.show) <= SHOW,
    exacta: Boolean(p.exactaSecond) && p.exactaFirst !== p.exactaSecond && at(f, p.exactaFirst) === 1 && at(f, p.exactaSecond) <= PLACE,
  };
}
