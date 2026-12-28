// One list from the two places goals are kept. Pure: data/all-goals.ts reads them and works out progress.
export type OneGoal = {
  id: string; from: "ride" | "older"; title: string; kind: string; app: string; animalId: string | null;
  done: boolean; createdAt: string; endsOn: string | null;
  progress: { pct: number; words: string; met: boolean } | null;
  /** Shown when there is no progress bar, or under it. */
  rule: string | null;
  /** Older goals the member logs by hand. done: today already counts. */
  log: { doneToday: boolean } | null;
};

export type GoalGroups = { riding: OneGoal[]; riddenDone: OneGoal[]; other: OneGoal[]; otherDone: OneGoal[] };

/** Newest first, riding apart from the goals that belong to another app. */
export function groupGoals(goals: readonly OneGoal[]): GoalGroups {
  const sorted = [...goals].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const pick = (riding: boolean, done: boolean) => sorted.filter((g) => (g.app === "riding") === riding && g.done === done);
  return { riding: pick(true, false), riddenDone: pick(true, true), other: pick(false, false), otherDone: pick(false, true) };
}
