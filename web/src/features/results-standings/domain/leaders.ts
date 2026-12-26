export const LEADER_BY = { money: "Money counted", runs: "Runs", class_results: "Class results" } as const;
export type LeaderBy = keyof typeof LEADER_BY;
export type LeaderKind = "rider" | "horse";
export type LeadersPick = { kind: LeaderKind; by: LeaderBy };

export const readPick = (q: { who?: string; by?: string }): LeadersPick =>
  ({ kind: q.who === "horse" ? "horse" : "rider", by: q.by && Object.hasOwn(LEADER_BY, q.by) ? (q.by as LeaderBy) : "money" });

/** The Admin list "Not a name" as lower-case words. */
export const skipWords = (text: string) => text.split(";").map((w) => w.trim().toLowerCase()).filter(Boolean);

/** Equal amounts share a place, and the next one skips: 1, 2, 2, 4. */
export const placesOf = (amounts: number[]) => amounts.map((a) => amounts.indexOf(a) + 1);
