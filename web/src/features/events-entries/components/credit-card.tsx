import { EventForm } from "@/components/events/event-form";
import { money } from "@/lib/events-core";
import { spendCreditAction } from "../actions/use-credit";
import { creditLeft } from "../data/requests";
import { leftToPay, type Owes } from "../domain/event-payment";

/** Credit held with this show's office, when there is something left to use it on. */
export async function CreditCard({ event, owed }: { event: { id: string; slug: string }; owed: Owes }) {
  if (!leftToPay(owed)) return null;
  const credit = await creditLeft(event.id);
  if (credit <= 0) return null;
  return (
    <div className="grid gap-3 rounded-[14px] border border-gold-line bg-gold-soft p-4">
      <p>You have <strong className="num">{money(credit)}</strong> credit with this office.</p>
      <EventForm action={spendCreditAction} hidden={{ slug: event.slug, event: event.id }} submit="Use it here" />
    </div>
  );
}
