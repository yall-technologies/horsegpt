import { Field, Select, TextInput } from "@/components/care/fields";
import { Sheet } from "@/components/care/sheet";
import { longDate } from "@/lib/care-dates";
import { Badge } from "@core/ui/badge";
import { dropBillAction } from "../actions/drop-bill";
import { payBillAction } from "../actions/pay-bill";
import { saveBillAction } from "../actions/save-bill";
import { skipBillAction } from "../actions/skip-bill";
import type { Bill } from "../data/bills";
import { dollars } from "../domain/dollars";
import { boxAmount } from "../domain/form";
import { PAID_HOW, PAID_HOW_KEYS } from "../domain/line";
import { REPEATS } from "../domain/money-plan";
import { ActButton } from "./act-button";
import { BillFields, type BillChoices } from "./bill-fields";
import { SaveForm } from "./save-form";

export type BillWords = { category: string | null; horses: string };

/** One open bill. choices is null for a person who may only look. */
export function BillRow({ bill, words, late, today, choices }: { bill: Bill; words: BillWords; late: boolean; today: string; choices: BillChoices | null }) {
  return (
    <li data-testid="to-pay" className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h4 className="long-text min-w-0 flex-1 text-[17px] font-semibold">{bill.payee}</h4>
        {late && <Badge tone="danger">Late</Badge>}
        <span className="num text-[22px] font-semibold">{dollars(bill.amountCents)}</span>
      </div>
      <p className="flex flex-wrap gap-x-2 text-[15px] text-muted">
        <span>Pay by</span><span>{longDate(bill.dueOn)}</span>
        {bill.repeats !== "none" && <span>{REPEATS[bill.repeats]}</span>}
        {bill.autopay && <span>Pays itself</span>}
        {words.category && <span>{words.category}</span>}
        {words.horses && <span className="long-text">{words.horses}</span>}
      </p>
      {bill.notes && <p className="long-text text-[15px]">{bill.notes}</p>}
      {choices && (
        <div className="flex flex-wrap items-start gap-2">
          <Sheet label={<>Mark paid<span className="sr-only">: {bill.payee}</span></>} title="Mark paid" icon="check">
            <SaveForm action={payBillAction} label="Save as paid" name="Mark paid">
              <p className="text-muted">This writes down that you paid it. No money is moved.</p>
              <input type="hidden" name="id" value={bill.id} />
              <Field label="Day you paid" htmlFor={`paid-on-${bill.id}`}><TextInput id={`paid-on-${bill.id}`} name="paid_on" type="date" required max={today} defaultValue={today} /></Field>
              <Field label="Amount ($)" htmlFor={`paid-amount-${bill.id}`}><TextInput id={`paid-amount-${bill.id}`} name="amount" required inputMode="decimal" defaultValue={boxAmount(bill.amountCents)} /></Field>
              <Field label="How you paid" htmlFor={`paid-how-${bill.id}`}>
                <Select id={`paid-how-${bill.id}`} name="how" defaultValue="check">{PAID_HOW_KEYS.map((k) => <option key={k} value={k}>{PAID_HOW[k]}</option>)}</Select>
              </Field>
            </SaveForm>
          </Sheet>
          <Sheet label={<>Change<span className="sr-only">: {bill.payee}</span></>} title="Change bill" icon="pencil" variant="secondary">
            <SaveForm action={saveBillAction} label="Save changes" name="Change bill"><BillFields bill={bill} choices={choices} /></SaveForm>
          </Sheet>
          <ActButton action={skipBillAction} fields={{ id: bill.id }} label="Skip this one" about={bill.payee} sure="Tap again to skip" />
          <ActButton action={dropBillAction} fields={{ id: bill.id }} label="Remove" about={bill.payee} sure="Tap again to remove" />
        </div>
      )}
    </li>
  );
}
