import { Field as Box, Select, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { dueWords, shortDate } from "@/lib/care-dates";
import { dollarBox, dollars, facts } from "@core/forms/show";
import { MoreBox } from "@core/ui/more-box";
import { SureForm } from "@core/ui/sure-form";
import { payRent } from "../actions/pay-rent";
import { undoRent } from "../actions/undo-rent";
import { FIELD, PAID_HOW, wordOf } from "../config/limits";
import type { RentRow } from "../services/rows";

function PayForm({ r, today, out }: { r: RentRow; today: string; out: boolean }) {
  return (
    <ActionForm action={payRent} submit="Mark paid" hidden={{ id: r.id, lease_id: r.lease_id }} className="gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Box label="Day paid" htmlFor={`on-${r.id}`}><TextInput id={`on-${r.id}`} type="date" name="paid_on" required defaultValue={today} /></Box>
        <Box label="Dollars paid" htmlFor={`paid-${r.id}`}><TextInput id={`paid-${r.id}`} name="paid" inputMode="decimal" required defaultValue={dollarBox(r.amount_cents)} /></Box>
        <Box label="How it was paid" htmlFor={`how-${r.id}`}><Select id={`how-${r.id}`} name="paid_how">{Object.entries(PAID_HOW).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Box>
        <Box label="Note" htmlFor={`note-${r.id}`} hint="Like a check number."><TextInput id={`note-${r.id}`} name="note" maxLength={FIELD.address} /></Box>
      </div>
      {!out && <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="to_money" value="1" defaultChecked className="h-5 w-5" />Put it in Money as an expense</label>}
    </ActionForm>
  );
}
/** Rent dates of one lease: paid ones say when and how, unpaid ones can be marked paid. */
export function RentList({ rents, today, out }: { rents: RentRow[]; today: string; out: boolean }) {
  return (
    <ul className="grid gap-3">
      {rents.map((r) => (
        <li key={r.id} className="grid gap-1 border-t border-line pt-3">
          <p className="font-semibold">{dollars(r.paid_on ? r.paid_cents ?? r.amount_cents : r.amount_cents)}, {r.paid_on ? `paid ${shortDate(r.paid_on, today)}` : `due ${shortDate(r.due_on, today)}`}</p>
          {r.paid_on ? <p className="text-[15px] text-muted long-text">{facts(`For ${shortDate(r.due_on, today)}`, wordOf(PAID_HOW, r.paid_how), r.paid_cents !== null && r.paid_cents < r.amount_cents && `${dollars(r.amount_cents - r.paid_cents)} short`, r.note)}</p>
            : <p className={r.due_on < today ? "text-[15px] font-semibold text-error" : "text-[15px] text-muted"}>{dueWords(r.due_on, today)}</p>}
          {r.paid_on ? <SureForm action={undoRent} hidden={{ id: r.id }} label="Not paid after all" sure="Tap again to mark it unpaid" /> : <MoreBox title="Mark paid"><PayForm r={r} today={today} out={out} /></MoreBox>}
        </li>
      ))}
    </ul>
  );
}
