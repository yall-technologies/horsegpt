import { EventForm } from "@/components/events/event-form";
import { Field, Select } from "@/components/care/fields";
import { money } from "@/lib/events-core";
import { payEventAction } from "../actions/pay";
import { cardFee, leftToPay, payChoices, type CardFee, type Owes } from "../domain/event-payment";

/** Paid so far, what's left, and the card button. Hidden unless Admin has card payments on and a test key is there. */
export function PayCard({ event, owed, partsMax, justPaid, canPay, fee }: { event: { id: string; slug: string }; owed: Owes; partsMax: number; justPaid: boolean; canPay: boolean; fee: CardFee }) {
  const choices = canPay ? payChoices(owed, partsMax) : [];
  const how = (c: { parts: number; cents: number }) => {
    const words = c.parts === 1 ? `All of it: ${money(c.cents)}` : `First of ${c.parts} payments: ${money(c.cents)}`, extra = cardFee(c.cents, fee);
    return extra ? `${words} + ${money(extra)} card fee = ${money(c.cents + extra)}` : words;
  };
  if (!owed.paid_cents && !choices.length) return null;
  return (
    <div className="grid gap-3 rounded-[14px] border border-line bg-side p-4">
      {justPaid && <p role="status" className="rounded-[12px] border border-ok-line bg-ok-soft px-3 py-2 font-semibold">Test payment received. No real money moved.</p>}
      <p className="num">Paid so far: <strong>{money(Math.min(owed.paid_cents, owed.total_cents))}</strong> · Left to pay: <strong data-testid="left-to-pay">{money(leftToPay(owed))}</strong></p>
      {choices.length > 0 && (
        <EventForm action={payEventAction} hidden={{ slug: event.slug, event: event.id }} submit="Pay with a test card">
          <Field label="How much now?" htmlFor="pay-parts" hint="This is a test. Only test cards work, and no real money moves.">
            <Select id="pay-parts" name="parts">{choices.map((c) => <option key={c.parts} value={c.parts}>{how(c)}</option>)}</Select>
          </Field>
        </EventForm>
      )}
    </div>
  );
}
