// Points in a challenge between friends or a barn, from published results only. No money and no prize.
import { bestPlace, dayOf, didRun, gotPaid, type RecordLine } from "./lines.ts";
import { runGroups } from "../../../../lib/same-run.ts";

export type Points = { points_run: number; points_check: number; points_win: number };
export type Score = { runs: number; checks: number; wins: number; points: number };

/** A run in several classes counts once. A check and a win add to the run's own points. */
export function scoreOf(lines: RecordLine[], from: string, to: string, p: Points): Score {
  const runs = runGroups(lines.filter((l) => didRun(l) && dayOf(l) >= from && dayOf(l) <= to));
  const checks = runs.filter((r) => r.some(gotPaid)).length;
  const wins = runs.filter((r) => bestPlace(r) === 1).length;
  return { runs: runs.length, checks, wins, points: runs.length * p.points_run + checks * p.points_check + wins * p.points_win };
}

const DAY_END = 10;
/** Someone who joined after the challenge was under way could already see who was winning, so the board says when they came in. */
export function joinedLate(c: { starts_on: string; created_at: string }, joined: string): boolean {
  const day = joined.slice(0, DAY_END);
  return day > c.starts_on && day > c.created_at.slice(0, DAY_END);
}

export type Phase = "soon" | "on" | "over";
export const phaseOf = (c: { starts_on: string; ends_on: string }, today: string): Phase => (today < c.starts_on ? "soon" : today > c.ends_on ? "over" : "on");
export const PHASE_LABEL: Record<Phase, string> = { soon: "Starts soon", on: "Running now", over: "Finished" };
