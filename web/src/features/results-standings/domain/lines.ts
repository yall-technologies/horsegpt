// What one published result line says, in the words every records screen shares.
export type RecordLine = {
  event_date: string | null; event_name: string | null; event_src: string | null; event_ref: string | null; city: string | null; state: string | null;
  class_name: string | null; discipline: string | null; go_round: string | null; place: string | null; time_sec: number | null; score: number | null;
  money: number | null; horse: string | null; rider: string | null; source_label: string | null; source_url: string | null;
};

const YEAR_END = 4;
const DAY_END = 10;
const NO_SPORT = "Sport not listed";

export const yearOf = (l: Pick<RecordLine, "event_date">) => l.event_date?.slice(0, YEAR_END) ?? null;
export const dayOf = (l: Pick<RecordLine, "event_date">) => l.event_date?.slice(0, DAY_END) ?? "";
export const sportOf = (l: Pick<RecordLine, "discipline">) => l.discipline?.trim() || NO_SPORT;

// "3", "3rd" and "3rd 99D" are third. "4D" is a division and "0 pts" a score.
const PLACE = /^([1-9]\d*)(?:$|(?:st|nd|rd|th)\b)/i;
/** The place as a number, or null for a word such as Out, No time or Average. */
export function placeNumber(place: string | null): number | null {
  const n = PLACE.exec(place?.trim() ?? "")?.[1];
  return n ? Number(n) : null;
}
/** Scratched horses never ran and an exhibition is practice, so no rate or form counts them. */
const NO_RUN: ReadonlySet<string | null> = new Set(["Out", "Exhibition"]);
export const didRun = (l: Pick<RecordLine, "place">) => !NO_RUN.has(l.place);
export const gotPaid = (l: Pick<RecordLine, "money">) => (l.money ?? 0) > 0;
/** Several lines of one run: its best place, or null. */
export const bestPlace = (run: Pick<RecordLine, "place">[]) => run.reduce<number | null>((best, l) => {
  const n = placeNumber(l.place);
  return n != null && (best == null || n < best) ? n : best;
}, null);
export const moneyOf = (lines: Pick<RecordLine, "money">[]) => lines.reduce((sum, l) => sum + (l.money ?? 0), 0);
