import { Figure } from "@/components/results/figure";
import { count, usd } from "@/components/results/format";
import { percent, ratesOf } from "../domain/form";
import { perRun } from "../domain/compare";
import type { RecordLine } from "../domain/lines";

/** How often a run won or got a check, and what a run brought in on average. */
export function RateFigures({ lines }: { lines: RecordLine[] }) {
  const r = ratesOf(lines);
  const each = perRun(r);
  if (!r.runs || each == null) return null;
  return (
    <section aria-labelledby="rate-h" className="grid gap-2">
      <h2 id="rate-h">How often it pays</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Figure label="Got a check" value={`${percent(r.paid, r.runs)}%`} note={`${count(r.paid)} / ${count(r.runs)}`} />
        <Figure label="Won" value={`${percent(r.won, r.runs)}%`} note={`${count(r.won)} / ${count(r.runs)}`} />
        <Figure label="Money per run" value={usd(Math.round(each))} />
      </div>
      <p className="text-[15px] text-muted">Counts each run once, even when it ran in several classes. Scratched horses and exhibition runs are left out. Some sources only list the runs that got a check, so the real share can be lower.</p>
    </section>
  );
}
