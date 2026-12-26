export const LEADER_BY = { money: "Money", runs: "Runs", class_results: "Class results" } as const;
export type LeaderBy = keyof typeof LEADER_BY;
export const LEADER_KIND = { rider: "Riders", horse: "Horses", owner: "Owners", breeder: "Breeders", sire: "Sires", dam: "Dams" } as const;
export type LeaderKind = keyof typeof LEADER_KIND;
/** The periods the nightly totals hold. "all" is every year we hold. */
export const LEADER_YEARS = { "1": "Last 12 months", "5": "Last 5 years", all: "Every year we hold" } as const;
export type LeaderYears = keyof typeof LEADER_YEARS;
export type LeadersPick = { kind: LeaderKind; by: LeaderBy; years: LeaderYears };

const oneOf = <T extends object>(list: T, said: string | undefined, or: keyof T): keyof T => (said && Object.hasOwn(list, said) ? (said as keyof T) : or);
export const readPick = (q: { who?: string; by?: string; years?: string }): LeadersPick =>
  ({ kind: oneOf(LEADER_KIND, q.who, "rider"), by: oneOf(LEADER_BY, q.by, "money"), years: oneOf(LEADER_YEARS, q.years, "1") });

/** The Admin list "Not a name" as lower-case words. */
export const skipWords = (text: string) => text.split(";").map((w) => w.trim().toLowerCase()).filter(Boolean);

/** Equal amounts share a place, and the next one skips: 1, 2, 2, 4. */
export const placesOf = (amounts: number[]) => amounts.map((a) => amounts.indexOf(a) + 1);
