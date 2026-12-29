"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { Field, FormNote, TextInput } from "@/components/care/fields";
import { moveOrder } from "../actions/order-move";
import { TEXT } from "../domain/form";

/** The shop's next step: ready to pick up, or sent with its tracking number. */
export function MoveOrder({ order, pickup, moved, carrier, tracking }: { order: string; pickup: boolean; moved: boolean; carrier: string | null; tracking: string | null }) {
  const [state, run, pending] = useActionState(moveOrder, null);
  if (pickup && moved) return <FormNote result={state} />;
  return (
    <form action={run} className="grid gap-2">
      <input type="hidden" name="order" value={order} />
      <input type="hidden" name="to" value={pickup ? "ready" : "sent"} />
      {!pickup && (
        <div className="grid gap-2 md:grid-cols-2">
          <Field label="Carrier" htmlFor={`carrier-${order}`}><TextInput id={`carrier-${order}`} name="carrier" maxLength={TEXT.short} defaultValue={carrier ?? ""} /></Field>
          <Field label="Tracking number" htmlFor={`tracking-${order}`}><TextInput id={`tracking-${order}`} name="tracking" maxLength={TEXT.line} defaultValue={tracking ?? ""} /></Field>
        </div>
      )}
      <div><Button type="submit" variant={moved ? "secondary" : "primary"} disabled={pending}>{pending ? "Saving…" : pickup ? "Ready to pick up" : moved ? "Change tracking" : "Mark as sent"}</Button></div>
      <FormNote result={state} />
    </form>
  );
}
