// What a member wants to reach in a season, and how far along they are.
import type { Season } from "./season.ts";

export const GOAL_KIND = { runs: "Runs", shows: "Shows", checks: "Checks", wins: "Wins", money: "Money won in dollars" } as const;
export type GoalKind = keyof typeof GOAL_KIND;
export type Goal = { kind: GoalKind; target: number };

export const readGoalKind = (v: string): GoalKind | null => (Object.hasOwn(GOAL_KIND, v) ? (v as GoalKind) : null);
/** Whole dollars: a goal of $1,000 isn't met by $999.99. */
export const doneOf = (kind: GoalKind, s: Pick<Season, "runs" | "shows" | "paid" | "won" | "money">): number =>
  ({ runs: s.runs, shows: s.shows, checks: s.paid, wins: s.won, money: Math.floor(s.money) })[kind];
/** Whole percent, never 100 before the goal is met. */
export const shareOf = (done: number, target: number) => Math.min(100, Math.floor((Math.max(done, 0) / target) * 100));
