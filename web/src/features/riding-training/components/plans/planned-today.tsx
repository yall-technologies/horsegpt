import Link from "next/link";
import { Card } from "@core/ui/card";
import type { PlannedToday as Planned } from "../../data/planned-today";
import { CheckIn } from "./check-in";

/** Today's part of my running plans, ready to mark done. names: my horses, by id. */
export function PlannedToday({ rows, names }: { rows: readonly Planned[]; names: ReadonlyMap<string, string> }) {
  return (
    <section aria-labelledby="planned-h" className="mb-6 grid gap-3">
      <h2 id="planned-h">Planned for today</h2>
      <ul className="grid gap-3 md:grid-cols-2">
        {rows.map((r) => {
          const horse = r.animalId ? names.get(r.animalId) : undefined;
          return (
            <li key={`${r.planId}-${r.item}`}>
              <Card className="grid gap-2">
                <p className="font-semibold long-text">{r.title}{r.minutes > 0 && <span className="font-normal text-muted"> · {r.minutes} min</span>}</p>
                <p className="text-[15px] text-muted long-text">{horse && `${horse} · `}<Link href={`/ride/plans/${r.planId}`}>{r.plan}</Link></p>
                <CheckIn at={{ planId: r.planId, week: r.week, item: r.item }} state={r.state} label={r.title} />
              </Card>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
