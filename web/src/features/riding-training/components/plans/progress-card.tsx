import Link from "next/link";
import { Card } from "@core/ui/card";
import { tally, tallyWords, type ItemState } from "../../domain/plan-progress";
import { ProgressBar } from "../ride/progress-bar";

/** Planned against done: the whole plan, then each week. */
export function PlanProgress({ planId, weeks, shown }: { planId: string; weeks: ItemState[][]; shown: number }) {
  const all = tally(weeks.flatMap((w) => w.map((s) => s.status)));
  return (
    <Card className="grid gap-3">
      <h2>Planned and done</h2>
      <p className="font-semibold">Whole plan</p>
      <ProgressBar pct={all.pct} label="Whole plan progress" words={tallyWords(all)} />
      <ul className="grid gap-2" aria-label="Weeks">
        {weeks.map((w, i) => {
          const t = tally(w.map((s) => s.status));
          return (
            <li key={i} className="grid gap-1">
              <Link href={`/ride/plans/${planId}?w=${i + 1}`} scroll={false} aria-current={shown === i + 1 ? "true" : undefined}
                className="flex min-h-12 items-center font-semibold">Week {i + 1}{shown === i + 1 ? " (shown)" : ""}</Link>
              <ProgressBar pct={t.pct} label={`Week ${i + 1} progress`} words={tallyWords(t)} />
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
