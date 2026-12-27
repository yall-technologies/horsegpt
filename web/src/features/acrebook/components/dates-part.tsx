import { Field as Box, Select, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { dueWords, shortDate } from "@/lib/care-dates";
import { dollars, facts } from "@core/forms/show";
import { MoreBox } from "@core/ui/more-box";
import { SureForm } from "@core/ui/sure-form";
import { finishDate } from "../actions/finish-date";
import { removeAcreRow } from "../actions/remove";
import { saveDate } from "../actions/save-date";
import { DATE_KIND, FIELD, wordOf } from "../config/limits";
import type { OneParcel } from "../services/load-parcel";

function DateForm({ d }: { d: OneParcel }) {
  return (
    <ActionForm action={saveDate} submit="Save date" hidden={{ parcel_id: d.p.id }} className="gap-4">
      <Box label="Kind" htmlFor="date-kind"><Select id="date-kind" name="kind">{Object.entries(DATE_KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Box>
      <Box label="Title" htmlFor="date-title" hint="Blank uses the kind."><TextInput id="date-title" name="title" maxLength={FIELD.line} /></Box>
      <Box label="Due" htmlFor="date-due"><TextInput id="date-due" type="date" name="due_on" required /></Box>
      {d.mayMoney && <Box label="Amount in dollars" htmlFor="date-amount" hint="With an amount, only people who handle the money see this date."><TextInput id="date-amount" name="amount" inputMode="decimal" /></Box>}
      <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="every_year" value="1" defaultChecked className="h-5 w-5" />Comes every year</label>
      <Box label="Notes" htmlFor="date-notes"><TextInput id="date-notes" name="notes" maxLength={FIELD.note} /></Box>
    </ActionForm>
  );
}
/** Tax, exemption, insurance and permit dates. */
export function DatesPart({ d }: { d: OneParcel }) {
  const { today, mayEdit } = d, open = d.dates.filter((x) => !x.done_at), done = d.dates.filter((x) => x.done_at);
  return (
    <section className="grid gap-3" aria-labelledby="dates-title">
      <h2 id="dates-title">Tax and other dates</h2>
      {mayEdit && <MoreBox title="Add a date"><DateForm d={d} /></MoreBox>}
      {d.dates.length === 0 && <p className="text-muted">No dates yet. The ones you add show in Today and on the calendar.</p>}
      <ul className="grid gap-3">
        {[...open, ...done].map((x) => (
          <li key={x.id} className="grid gap-1 rounded-[14px] border border-line bg-card px-4 py-3">
            <p className="font-semibold long-text">{x.title}{x.amount_cents !== null && `, ${dollars(x.amount_cents)}`}</p>
            <p className={!x.done_at && x.due_on < today ? "text-[15px] font-semibold text-error" : "text-[15px] text-muted"}>{x.done_at ? `Done. It was due ${shortDate(x.due_on, today)}.` : `${dueWords(x.due_on, today)}, ${shortDate(x.due_on, today)}`}</p>
            <p className="text-[15px] text-muted long-text">{facts(wordOf(DATE_KIND, x.kind) !== x.title && wordOf(DATE_KIND, x.kind), x.every_year && "Every year", x.last_done_on && !x.done_at && `Last done ${shortDate(x.last_done_on, today)}`)}</p>
            {x.notes && <p className="text-[15px] long-text">{x.notes}</p>}
            {mayEdit && <div className="flex flex-wrap items-start gap-3">
              {!x.done_at && <ActionForm action={finishDate} submit="It's taken care of" variant="secondary" hidden={{ id: x.id }} />}
              <SureForm action={removeAcreRow} hidden={{ id: x.id, what: "date" }} label="Remove" sure="Tap again to remove" />
            </div>}
          </li>
        ))}
      </ul>
    </section>
  );
}
