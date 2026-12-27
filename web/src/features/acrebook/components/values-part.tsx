import { Field as Box, Select, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { shortDate } from "@/lib/care-dates";
import { dollars, facts } from "@core/forms/show";
import { acresWords } from "@core/map/shape";
import { MoreBox } from "@core/ui/more-box";
import { SureForm } from "@core/ui/sure-form";
import { removeAcreRow } from "../actions/remove";
import { saveValue } from "../actions/save-value";
import { FIELD, VALUE_KIND, wordOf } from "../config/limits";
import { perAcre } from "../domain/land-money";
import type { OneParcel } from "../services/load-parcel";

const WHOLE_DOLLAR = 100;
/** Whole dollars: an estimate to the cent would look surer than it is. */
const round = (cents: number) => dollars(Math.round(cents / WHOLE_DOLLAR) * WHOLE_DOLLAR);

function ValueForm({ parcel }: { parcel: string }) {
  return (
    <ActionForm action={saveValue} submit="Save value" hidden={{ parcel_id: parcel }} className="gap-4">
      <Box label="Kind" htmlFor="value-kind"><Select id="value-kind" name="kind">{Object.entries(VALUE_KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Box>
      <Box label="What it is" htmlFor="value-label" hint="Blank uses the kind."><TextInput id="value-label" name="label" maxLength={FIELD.line} placeholder="80 acres on Creek Road" /></Box>
      <div className="grid gap-4 sm:grid-cols-2">
        <Box label="Price or value in dollars" htmlFor="value-amount"><TextInput id="value-amount" name="amount" inputMode="decimal" required /></Box>
        <Box label="Acres in it" htmlFor="value-acres" hint="Needed for a sale nearby."><TextInput id="value-acres" name="acres" inputMode="decimal" /></Box>
        <Box label="Day" htmlFor="value-on"><TextInput id="value-on" type="date" name="valued_on" required /></Box>
        <Box label="Where it came from" htmlFor="value-source"><TextInput id="value-source" name="source" maxLength={FIELD.line} placeholder="County records" /></Box>
      </div>
      <Box label="Link" htmlFor="value-link"><TextInput id="value-link" type="url" name="source_url" maxLength={FIELD.url} placeholder="https://" /></Box>
      <Box label="Notes" htmlFor="value-notes"><TextInput id="value-notes" name="notes" maxLength={FIELD.note} /></Box>
    </ActionForm>
  );
}
function Estimate({ d }: { d: OneParcel }) {
  const e = d.estimate;
  if (e.perAcre === null) return <p className="text-muted">{`Add ${e.needed} sales nearby from the last ${d.rules.sales.years} years to see a price an acre. You have ${e.used}.`}</p>;
  return (
    <div className="grid gap-1 rounded-[14px] border border-line bg-card px-4 py-3">
      {e.total !== null && <p className="text-[20px] font-semibold">About {round(e.total)}</p>}
      <p>{round(e.perAcre)} an acre, the middle of {e.used} sales nearby you added. They ran from {round(e.low ?? e.perAcre)} to {round(e.high ?? e.perAcre)}.</p>
      {e.total === null && <p>Add this land&apos;s acres to see the whole price.</p>}
      <p className="text-[15px] text-muted">This is a rough guide, not an appraisal. Water, roads and buildings change the price.</p>
    </div>
  );
}
/** What the land is worth, for the people who handle its money. */
export function ValuesPart({ d }: { d: OneParcel }) {
  if (!d.mayMoney) return null;
  return (
    <section className="grid gap-3" aria-labelledby="values-title">
      <h2 id="values-title">What it&apos;s worth</h2>
      <Estimate d={d} />
      <MoreBox title="Add a sale or value"><ValueForm parcel={d.p.id} /></MoreBox>
      <ul className="grid gap-3">
        {d.values.map((v) => {
          const each = perAcre(v), from = v.source ?? "the record";
          return (
            <li key={v.id} className="grid gap-1 rounded-[14px] border border-line bg-card px-4 py-3">
              <p className="font-semibold long-text">{v.label}, {dollars(v.amount_cents)}</p>
              <p className="text-[15px] text-muted long-text">{facts(wordOf(VALUE_KIND, v.kind) !== v.label && wordOf(VALUE_KIND, v.kind), shortDate(v.valued_on, d.today), v.acres !== null && acresWords(Number(v.acres)), each !== null && `${round(each)} an acre`)}</p>
              {v.source_url ? <p className="text-[15px]"><a href={v.source_url} target="_blank" rel="noopener noreferrer" className="underline long-text">From {from}</a></p> : v.source && <p className="text-[15px] long-text">From {from}</p>}
              {v.notes && <p className="text-[15px] long-text">{v.notes}</p>}
              <SureForm action={removeAcreRow} hidden={{ id: v.id, what: "value" }} label="Remove" sure="Tap again to remove" />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
