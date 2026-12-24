// The come-back report as the database sends it, and its words. Counts only, never who.
export type Back = { day: number; could: number; on_day: number; later: number };
export type ComeBackReport = {
  days: number[]; counted_since: string | null; members: number; with_horse: number;
  active: { today: number; week: number; month: number };
  all: Back[];
  by_horse: { early_horse: boolean; day: number; could: number; later: number }[];
  weeks: { week: string; joined: number; with_horse: number; back: Back[] }[];
};

const PERCENT = 100;

/** "3 of 12 (25%)". With nobody to count yet it says so, so a zero is never made up. */
export function shareWords(part: number, of: number): string {
  return of > 0 ? `${part.toLocaleString("en-US")} of ${of.toLocaleString("en-US")} (${Math.round((part / of) * PERCENT)}%)` : "Too early";
}

export const dayWords = (day: number) => (day === 1 ? "The next day" : `After ${day} days`);

export const backOn = (list: Back[], day: number): Back => list.find((b) => b.day === day) ?? { day, could: 0, on_day: 0, later: 0 };
