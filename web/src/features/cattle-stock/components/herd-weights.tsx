import { Card } from "@core/ui/card";
import { longDate } from "@/lib/care-dates";
import { gain, reaches } from "../domain/ready";
import type { Weight } from "../domain/types";

const average = (n: number[]) => n.reduce((s, x) => s + x, 0) / n.length;
const pounds = (n: number, places: number) => n.toLocaleString("en-US", { maximumFractionDigits: places });

/** What the scale says about the herd: average weight, average gain and when the middle animal should reach the target. */
export function HerdWeights({ animals, weights, target }: { animals: string[]; weights: Weight[]; target: number | null }) {
  const each = animals.map((id) => weights.filter((w) => w.stock_id === id)).filter((w) => w.length > 0);
  const last = each.map((w) => [...w].sort((a, b) => a.weighed_on.localeCompare(b.weighed_on)).at(-1)?.weight_lb ?? 0);
  const gains = each.flatMap((w) => { const g = gain(w); return g ? [g.perDay] : []; });
  const days = target ? each.flatMap((w) => reaches(w, target) ?? []).sort() : [];
  const middle = days[Math.floor((days.length - 1) / 2)];
  return (
    <section aria-labelledby="weights-h" className="grid gap-2">
      <h2 id="weights-h" className="text-[17px]">Weights</h2>
      <Card className="grid gap-1.5">
        {each.length === 0 ? <p className="text-muted">No weights are written down for these animals yet. Weigh them from the Log page.</p> : (
          <>
            <p>Average weight <span className="num font-bold">{pounds(average(last), 0)} lb</span>, from the last weight of {each.length} of {animals.length} animals.</p>
            {gains.length === 0 ? <p className="text-muted">No animal has been weighed on two different days, so there is no gain to show.</p>
              : <p>Average gain <span className="num font-bold">{pounds(average(gains), 2)} lb a day</span>, from {gains.length} {gains.length === 1 ? "animal" : "animals"} weighed more than once.</p>}
            {target && (middle
              ? <p>Target {pounds(target, 0)} lb: the middle animal should be there around <span className="font-bold">{longDate(middle)}</span>. This is an estimate from {days.length} of {animals.length} animals at their latest pace.</p>
              : <p className="text-muted">Target {pounds(target, 0)} lb: there is not enough gain on record to estimate a day.</p>)}
          </>
        )}
      </Card>
    </section>
  );
}
