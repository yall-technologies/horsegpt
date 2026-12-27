"use client";
import { useId } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Sheet } from "@/components/care/sheet";
import { boxAmount, PaidHowField, SaveForm } from "@features/money";
import { loanPayAction } from "../actions/loan-pay-action";
import { loanSaveAction } from "../actions/loan-save-action";
import { BOXES } from "../config/limits";
import { ahead, EVERY, EVERY_KEYS, nextOf, totalOf, type Loan, type LoanChoices, type Payment } from "../domain/loan";

/** How much is owed and how it is paid back. The database works out every payment from these. */
function Terms({ loan }: { loan?: Loan }) {
  const id = useId(), next = loan && nextOf(loan), count = loan ? ahead(loan).count : 0;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Still owed today ($)" htmlFor={`${id}-owed`}><TextInput id={`${id}-owed`} name="owed" inputMode="decimal" autoComplete="off" required defaultValue={boxAmount(loan?.owedCents)} /></Field>
      <Field label="Interest for a year (%)" htmlFor={`${id}-rate`} hint="Like 5.5. Empty means none."><TextInput id={`${id}-rate`} name="rate" inputMode="decimal" autoComplete="off" defaultValue={loan?.ratePct || ""} aria-describedby={`${id}-rate-hint`} /></Field>
      <Field label="How often you pay" htmlFor={`${id}-every`}><Select id={`${id}-every`} name="every" defaultValue={loan?.every ?? "month"}>{EVERY_KEYS.map((k) => <option key={k} value={k}>{EVERY[k]}</option>)}</Select></Field>
      <Field label="Payments left" htmlFor={`${id}-count`}><TextInput id={`${id}-count`} name="payments" inputMode="numeric" autoComplete="off" required defaultValue={count || ""} /></Field>
      <Field label="Day of the next payment" htmlFor={`${id}-next`}><TextInput id={`${id}-next`} name="next" type="date" required defaultValue={next?.dueOn ?? ""} /></Field>
      <Field label="Each payment ($)" htmlFor={`${id}-payment`} hint="From your loan papers. Leave it empty and we work it out."><TextInput id={`${id}-payment`} name="payment" inputMode="decimal" autoComplete="off" defaultValue={count > 1 && next ? boxAmount(totalOf(next)) : ""} aria-describedby={`${id}-payment-hint`} /></Field>
    </div>
  );
}
function Links({ loan, choices }: { loan?: Loan; choices: LoanChoices }) {
  const id = useId(), debts = choices.debts.filter((d) => !d.loanId || d.loanId === loan?.id);
  return (
    <>
      <Field label="In What you own and owe" htmlFor={`${id}-asset`} hint="Linked, its amount goes down there with each payment you mark.">
        <Select id={`${id}-asset`} name="asset" defaultValue={loan ? loan.assetId ?? "" : "new"} aria-describedby={`${id}-asset-hint`}>
          <option value="">Not linked</option>{!loan?.assetId && <option value="new">Add it there</option>}
          {debts.map((d) => <option key={d.id} value={d.id} data-no-translate>{d.name}</option>)}
        </Select>
      </Field>
      {choices.applications.length > 0 && <Field label="Application it came from" htmlFor={`${id}-app`}><Select id={`${id}-app`} name="application" defaultValue={loan?.applicationId ?? ""}><option value="">None</option>{choices.applications.map((a) => <option key={a.id} value={a.id} data-no-translate>{a.name}</option>)}</Select></Field>}
    </>
  );
}
/** Adds a loan or changes one. A loan that is paid off only changes its words. */
export function LoanSheet({ barnId, loan, choices }: { barnId: string | null; loan?: Loan; choices: LoanChoices }) {
  const id = useId(), title = loan ? "Change this loan" : "Add a loan", paidOff = loan?.owedCents === 0;
  return (
    <Sheet label={title} title={title} icon={loan ? "pencil" : "plus"} variant={loan ? "secondary" : "primary"}>
      <SaveForm action={loanSaveAction} name={title} label={loan ? "Save changes" : "Add loan"}>
        {loan ? <input type="hidden" name="id" value={loan.id} /> : barnId && <input type="hidden" name="barn" value={barnId} />}
        {loan && <input type="hidden" name="owed_was" value={loan.owedCents} />}
        {paidOff && <input type="hidden" name="paid_off" value="1" />}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name of the loan" htmlFor={`${id}-name`}><TextInput id={`${id}-name`} name="name" required maxLength={BOXES.name} defaultValue={loan?.name ?? ""} /></Field>
          <Field label="Who you owe" htmlFor={`${id}-lender`}><TextInput id={`${id}-lender`} name="lender" maxLength={BOXES.name} defaultValue={loan?.lender ?? ""} /></Field>
        </div>
        {!paidOff && <><Terms loan={loan} /><Links loan={loan} choices={choices} /></>}
        <Field label="Notes, not in the packet" htmlFor={`${id}-notes`} hint="Never type a bank or account number."><TextArea id={`${id}-notes`} name="notes" maxLength={BOXES.notes} defaultValue={loan?.notes ?? ""} aria-describedby={`${id}-notes-hint`} /></Field>
      </SaveForm>
    </Sheet>
  );
}
/** Marks the next payment made. It writes it down; it pays nobody. */
export function PayForm({ payment, today }: { payment: Payment; today: string }) {
  const id = useId();
  return (
    <SaveForm action={loanPayAction} name="Mark a payment made" label="Mark it paid">
      <input type="hidden" name="id" value={payment.id} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Day you paid" htmlFor={id}><TextInput id={id} name="day" type="date" required max={today} defaultValue={payment.dueOn < today ? payment.dueOn : today} /></Field>
        <PaidHowField />
      </div>
    </SaveForm>
  );
}
