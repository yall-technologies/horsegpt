import { Field, Select, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { payAccount } from "../actions/pay-account";
import { FIELD, PAID_HOW } from "../config/limits";

/** Writes down a payment, or a credit the store gives. */
export function PayForm({ account, kind }: { account: string; kind: "payment" | "credit" }) {
  const pay = kind === "payment";
  return (
    <ActionForm action={payAccount} submit={pay ? "Save payment" : "Give the credit"} hidden={{ account, kind }} className="gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="How much, in dollars" htmlFor={`${kind}-amount`}><TextInput id={`${kind}-amount`} name="amount" required inputMode="decimal" /></Field>
        {pay && <Field label="How they paid" htmlFor="pay-how"><Select id="pay-how" name="how" defaultValue="check">{Object.entries(PAID_HOW).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>}
      </div>
      <Field label={pay ? "Check number or note" : "What it's for"} htmlFor={`${kind}-what`}><TextInput id={`${kind}-what`} name="what" maxLength={FIELD.line} /></Field>
      {pay && <p className="text-[15px] text-muted">This writes down money you already have. It doesn&apos;t charge anyone.</p>}
    </ActionForm>
  );
}
