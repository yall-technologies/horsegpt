import { ActionForm } from "@/components/breeding/action-form";
import { Disclosure } from "@/components/breeding/bits";
import { Field, TextArea, TextInput } from "@/components/care/fields";
import { moveSemenOrder } from "../actions/move-semen-order";
import { TEXT } from "../config/limits";
import { movesFor, type OrderMove } from "../domain/order-words";
import type { SemenOrder } from "../domain/orders-types";

const WORDS: Record<OrderMove, string> = {
  accepted: "Accept", declined: "Turn it down", shipped: "Mark it shipped", arrived: "It arrived", cancelled: "Cancel the order", container_back: "Container is back",
};

/** Only the buttons this side may press now. */
export function OrderMoves({ o, today }: { o: SemenOrder; today: string }) {
  const moves = movesFor(o.side, o.state, Boolean(o.container_back_on));
  if (!moves.length) return null;
  return (
    <div className="grid gap-3 border-t border-line pt-3">
      {moves.map((to) => <Move key={to} to={to} id={o.id} today={today} />)}
    </div>
  );
}

function Move({ to, id, today }: { to: OrderMove; id: string; today: string }) {
  const hidden = { order: id, to };
  if (to === "arrived" || to === "container_back") return <ActionForm action={moveSemenOrder} submit={WORDS[to]} hidden={hidden} />;
  const uid = `${to}-${id}`;
  const form = (
    <ActionForm action={moveSemenOrder} submit={WORDS[to]} hidden={hidden} variant={to === "declined" || to === "cancelled" ? "secondary" : "primary"}>
      {(to === "accepted" || to === "declined") && (
        <Field label="Note (optional)" htmlFor={`${uid}-note`} hint="Leave it empty if they're under 18, and write to their parent.">
          <TextArea id={`${uid}-note`} name="answer" maxLength={TEXT.note} aria-describedby={`${uid}-note-hint`} />
        </Field>
      )}
      {to === "shipped" && (
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Courier" htmlFor={`${uid}-courier`}><TextInput id={`${uid}-courier`} name="courier" maxLength={TEXT.courier} autoComplete="off" /></Field>
          <Field label="Tracking number" htmlFor={`${uid}-tracking`}><TextInput id={`${uid}-tracking`} name="tracking" maxLength={TEXT.tracking} autoComplete="off" /></Field>
          <Field label="Shipped on" htmlFor={`${uid}-on`}><TextInput id={`${uid}-on`} name="shipped_on" type="date" max={today} defaultValue={today} /></Field>
        </div>
      )}
    </ActionForm>
  );
  return to === "accepted" ? form : <Disclosure summary={WORDS[to]}>{form}</Disclosure>;
}
