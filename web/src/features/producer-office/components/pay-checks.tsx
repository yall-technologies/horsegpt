import Link from "next/link";
import { money, whenIn } from "@/lib/producer-core";
import { liveNumbers } from "@core/policy/live";
import { Badge } from "@core/ui/badge";
import { ErrorState } from "@core/ui/error-state";
import { Field, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { payCheckSetAction } from "../actions/pay-check-set";
import { payoutChecks } from "../data/pay-read";
import { checkState, methodWords, waitingTooLong, type PayCheck } from "../domain/pay-lines";
import { Line, Section, cardClass, linkClass, summaryClass } from "./section";

function Row({ c, eventId, tz, late }: { c: PayCheck; eventId: string; tz: string; late: boolean }) {
  const which = <span className="sr-only">: {c.payee_name}, {money(c.amount_cents)}</span>;
  return (
    <li className={cardClass}>
      <p><strong>{c.payee_name}</strong> · <span className="num">{money(c.amount_cents)}</span></p>
      <p className="text-[15.5px] text-muted">{methodWords(c.method)}{c.check_no ? ` ${c.check_no}` : ""} · {whenIn(c.paid_at, tz)}</p>
      <p className="flex flex-wrap items-center gap-2"><Badge tone={c.status === "void" ? "danger" : c.status === "claimed" ? "ok" : "neutral"}>{checkState(c)}</Badge>{late && <Badge tone="warn">Not cashed yet</Badge>}</p>
      {c.void_reason && <p className="text-[15.5px]">{c.void_reason}</p>}
      {c.status !== "void" && (
        <div className="flex flex-wrap items-start gap-3">
          {c.status === "paid" && <OfficeForm inline action={payCheckSetAction} hidden={{ event: eventId, check: c.id, status: "claimed" }} submit={<>Cashed{which}</>} />}
          {c.status === "paid" && c.method === "check" && <Link className={`${linkClass} inline-flex min-h-11 items-center`} href={`/print/checks/${eventId}?check=${c.id}`}>Print{which}</Link>}
          <details>
            <summary className={summaryClass}>Void{which}</summary>
            <OfficeForm action={payCheckSetAction} hidden={{ event: eventId, check: c.id, status: "void" }} variant="danger" submit={<>Void it{which}</>}>
              <Field label="Why are you voiding it?" htmlFor={`void-${c.id}`}><TextInput id={`void-${c.id}`} name="reason" maxLength={300} required /></Field>
            </OfficeForm>
          </details>
        </div>
      )}
    </li>
  );
}

export async function PayChecks({ eventId, tz }: { eventId: string; tz: string }) {
  const [checks, limits] = await Promise.all([payoutChecks(eventId), liveNumbers(["producer_unclaimed_days"])]);
  const now = new Date().getTime();
  return (
    <Section id="checks" title="Checks and cash handed over">
      {checks.failed ? <ErrorState title="The list can't be read right now" body="What you saved is safe. Try again in a minute." />
        : !checks.rows.length ? <Line>Nothing handed over yet.</Line>
          : <ul className="grid gap-3">{[...checks.rows].reverse().map((c) => <Row key={c.id} c={c} eventId={eventId} tz={tz} late={waitingTooLong(c, limits.producer_unclaimed_days, now)} />)}</ul>}
    </Section>
  );
}
