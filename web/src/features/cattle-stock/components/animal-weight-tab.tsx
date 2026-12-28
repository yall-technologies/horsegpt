// Weight: the form, the gain, when it should reach its target, and every weight.
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { readLiveFlag } from "@core/policy/live-flag";
import { longDate } from "@/lib/care-dates";
import { stockNumbers } from "../data/rules";
import { allHerds, type AnimalFile } from "../data/stock";
import { gain, reaches } from "../domain/ready";
import type { Animal } from "../domain/types";
import { isHere } from "../domain/words";
import { weightText } from "./animal-lines";
import { RecordList } from "./record-list";
import { RemoveLine } from "./remove-line";
import { WeightForm } from "./weight-form";
import { WeightPlot } from "./weight-plot";

const PLACES = { minimumFractionDigits: 0, maximumFractionDigits: 2 } as const;

export async function AnimalWeightTab({ animal, file, today, edit }: { animal: Animal; file: AnimalFile; today: string; edit: boolean }) {
  const [herds, numbers, offline] = await Promise.all([allHerds(), stockNumbers(), readLiveFlag("stock_offline")]);
  const herd = herds.rows.find((h) => !h.archived_at && h.target_weight_lb && file.herdIds.includes(h.id));
  const target = herd?.target_weight_lb ?? numbers.stock_target_weight;
  const g = gain(file.weights), day = reaches(file.weights, target), last = file.weights[0];
  const rate = (n: number) => `${Math.abs(n).toLocaleString("en-US", PLACES)} lb a day`;
  const way = (n: number) => (n < 0 ? "losing" : "gaining");
  const forecast = last && last.weight_lb >= target ? `It has reached the target of ${target} lb.`
    : day ? `At its latest pace it should reach ${target} lb about ${longDate(day)}. This is an estimate.` : `It isn't gaining lately, so there is no date for reaching ${target} lb.`;
  return (
    <div className="grid gap-5">
      {isHere(animal) && <Card><h2 className="mb-3 text-[17px]">Add a weight</h2><WeightForm stockId={animal.id} today={today} offline={offline} /></Card>}
      {herds.failed && <ErrorState title="Your herds can't be read right now" body="Nothing is lost. Try again in a minute." />}
      {file.weights.length === 0 ? !file.partFailed && <EmptyState icon="gauge" title="No weights yet" body="Add a weight to start tracking how it is gaining." /> : (
        <section aria-labelledby="weights-h" className="grid gap-3">
          <h2 id="weights-h" className="text-[17px]">Weights</h2>
          {g ? (
            <div className="grid gap-1">
              <p>{g.perDay < 0 ? "Lost" : "Gained"} <span className="num font-semibold">{rate(g.perDay)}</span> over {g.days} days, and {way(g.lately)} <span className="num font-semibold">{rate(g.lately)}</span> lately.</p>
              {!herds.failed && <p>{forecast}</p>}
            </div>
          ) : !file.partFailed && <p className="text-muted">Add a weight on another day to see how fast it is gaining.</p>}
          <WeightPlot weights={file.weights} />
          <RecordList lines={file.weights.map((w) => ({ id: w.id, day: w.weighed_on, text: weightText(w), action: edit ? <RemoveLine row={w.id} table="weight" label={`Delete the weight from ${longDate(w.weighed_on)}`} /> : undefined }))} />
        </section>
      )}
    </div>
  );
}
