import { Field, Select, TextInput } from "@/components/care/fields";
import { EventForm } from "@/components/events/event-form";
import { money } from "@/lib/events-core";
import { takePaymentAction } from "../actions/take-payment";
import { owedList, type OwedRow } from "../data/requests";
import { dollarsInput, leftCents, PAY_HOWS } from "../domain/requests";
import { Line, Section } from "./section";

/** Who still owes the office, and taking their cash, check or card. */
export async function OfficeOwed({ eventId }: { eventId: string }) {
  const { rows, failed } = await owedList(eventId);
  const owing = rows.filter((r) => leftCents(r) > 0), done = rows.filter((r) => !leftCents(r));
  return (
    <Section id="owed" title="Who owes the office" sub="Each payment you take here also goes in the money book.">
      {failed ? <p role="alert">This list can&apos;t be read right now. Try again in a minute.</p> : !rows.length ? <Line>Nobody owes anything yet.</Line> : (
        <>
          <p className="text-[19px] font-bold num">Still owed: {money(owing.reduce((sum, r) => sum + leftCents(r), 0))}</p>
          {owing.length ? <ul className="grid gap-2">{owing.map((r) => <Person key={r.user_id} r={r} eventId={eventId} />)}</ul> : <Line>Everyone is paid up.</Line>}
          {done.length > 0 && (
            <details>
              <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold">Paid up ({done.length})</summary>
              <ul className="mt-2 grid gap-2">{done.map((r) => <Person key={r.user_id} r={r} eventId={eventId} />)}</ul>
            </details>
          )}
        </>
      )}
    </Section>
  );
}

function Person({ r, eventId }: { r: OwedRow; eventId: string }) {
  const left = leftCents(r), over = Math.max(0, r.paid_cents - r.total_cents), id = r.user_id;
  return (
    <li className="grid gap-2 rounded-[14px] border border-line bg-card p-4">
      <p className="font-semibold long-text">{r.name}</p>
      <p className="text-[15px] num">Entries: {r.entries} · Total: {money(r.total_cents)} · Paid: {money(r.paid_cents)} · Left: <strong>{money(left)}</strong>{over > 0 ? ` · Paid over: ${money(over)}` : ""}{r.credit_cents > 0 ? ` · Credit they still have: ${money(r.credit_cents)}` : ""}</p>
      {left > 0 && (
        <EventForm action={takePaymentAction} hidden={{ event: eventId, payer: id }} variant="secondary" submit={<>Take payment<span className="sr-only"> from {r.name}</span></>}>
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Amount ($)" htmlFor={`oa-${id}`}><TextInput id={`oa-${id}`} name="amount" inputMode="decimal" defaultValue={dollarsInput(left)} /></Field>
            <Field label="How" htmlFor={`oh-${id}`}><Select id={`oh-${id}`} name="how">{PAY_HOWS.map(([v, words]) => <option key={v} value={v}>{words}</option>)}</Select></Field>
            <Field label="Note (optional)" htmlFor={`on-${id}`}><TextInput id={`on-${id}`} name="note" maxLength={300} /></Field>
          </div>
        </EventForm>
      )}
    </li>
  );
}
