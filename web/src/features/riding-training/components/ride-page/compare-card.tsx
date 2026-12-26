import { Card } from "@core/ui/card";
import { ErrorState } from "@core/ui/error-state";
import { Field, Select } from "@/components/care/fields";
import { longDate } from "@/lib/care-dates";
import { compareChoices, getLog, type TrainingLog } from "../../data/rides";
import { compareRides } from "../../domain/compare";
import { shownGaits } from "../../domain/gait-edit";
import { distWords, type Units } from "../../domain/ride-core";
import { compareWords } from "../../domain/ride-show";

const name = (r: TrainingLog, u: Units) => [longDate(r.on_date), r.distance_m ? distWords(r.distance_m, u) : r.what].filter(Boolean).join(", ");

/** This ride beside another of mine on the same horse or route. ?with=<id> picks it. */
export async function CompareCard({ log, withId, units }: { log: TrainingLog; withId?: string; units: Units }) {
  const choices = await compareChoices(log);
  const other = withId && withId !== log.id ? await getLog(withId) : null;
  const picked = other && other.rider_id === log.rider_id ? other : null;
  if (!choices.failed && choices.rows.length === 0) return null;
  return (
    <Card className="grid gap-3">
      <h2>Compare</h2>
      {choices.failed ? <ErrorState title="Your other rides didn't load." body="Reload the page to try again." /> : (
        <form method="get" action={`/ride/${log.id}`} className="flex flex-wrap items-end gap-2">
          <Field label="Compare with" htmlFor="compare-with" className="min-w-0 flex-1">
            <Select id="compare-with" name="with" key={picked?.id ?? ""} defaultValue={picked?.id ?? choices.rows[0]?.id}>
              {choices.rows.map((r) => <option key={r.id} value={r.id}>{name(r, units)}</option>)}
            </Select>
          </Field>
          <button type="submit" className="btn btn-secondary min-h-12">Compare</button>
        </form>
      )}
      {picked && (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Both rides">
          <table className="w-full text-left text-[15px]">
            <caption className="sr-only">This ride beside the ride of {longDate(picked.on_date)}</caption>
            <thead><tr><th scope="col" className="pr-2">Number</th><th scope="col" className="pr-2">This ride</th><th scope="col">{longDate(picked.on_date)}</th></tr></thead>
            <tbody>
              {compareRides({ ...log, gaits: shownGaits(log) }, { ...picked, gaits: shownGaits(picked) }).map((r) => (
                <tr key={r.label} className="border-t border-line"><th scope="row" className="py-1 pr-2 font-semibold">{r.label}</th>
                  <td className="num pr-2">{compareWords(r.kind, r.a, units)}</td><td className="num">{compareWords(r.kind, r.b, units)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
