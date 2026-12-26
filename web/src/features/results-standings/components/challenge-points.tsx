import type { Points } from "../domain/challenge";

/** How this challenge counts, with a label and a number each. */
export function ChallengePoints({ p }: { p: Points }) {
  const rows: [string, number][] = [["A run", p.points_run], ["A check, on top", p.points_check], ["A win, on top", p.points_win]];
  return <dl className="flex flex-wrap gap-x-5 gap-y-1 text-[15.5px]">{rows.map(([label, n]) => <div key={label} className="flex gap-1.5"><dt className="text-muted">{label}</dt><dd className="font-semibold num">{n}</dd></div>)}</dl>;
}
