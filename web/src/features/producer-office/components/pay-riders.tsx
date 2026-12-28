import Link from "next/link";
import { money } from "@/lib/producer-core";
import { ErrorState } from "@core/ui/error-state";
import { payoutsDue } from "../data/pay-read";
import { classesToRework, maybeTwoPeople, roleWords, wonFor, type Due } from "../domain/pay-lines";
import { PayChecks } from "./pay-checks";
import { PayHandForm } from "./pay-hand-form";
import { Facts, Line, Section, cardClass, linkClass, summaryClass } from "./section";

const CENTS = 100;

function Person({ d, eventId, rowId }: { d: Due; eventId: string; rowId: string }) {
  const left = Number(d.due_cents);
  const name = d.payee_name;
  const stale = classesToRework(d);
  return (
    <li className={cardClass}>
      <h3 className="text-[18px]">{name ?? "Name to be added"}</h3>
      <Facts label={`Money for ${name ?? "a person with no name yet"}`} items={[["Won", money(d.won_cents)], ["Handed over", money(d.paid_cents)], ["Left to pay", money(Math.max(left, 0))]]} />
      {left < 0 && <p className="font-semibold text-error">Paid <span className="num">{money(-left)}</span> too much after a correction.</p>}
      {name && left === 0 && <p className="font-semibold">Paid in full.</p>}
      {maybeTwoPeople(d) && <p className="text-[15.5px]">More than one horse under this name. If these are two people, give one of them a different name with <Link className={linkClass} href={`/producer/events/${eventId}?tab=scoring`}>Fix a result</Link> before you pay.</p>}
      {d.lines.length > 0 && (
        <details>
          <summary className={summaryClass}>What it&apos;s for<span className="sr-only">: {name ?? "no name yet"}</span></summary>
          <ul className="grid gap-1 text-[15.5px]">
            {d.lines.map((l) => <li key={l.payout}>{[wonFor(l), l.horse, roleWords(l.role)].filter(Boolean).join(" · ")} · <span className="num">{money(l.cents)}</span></li>)}
          </ul>
        </details>
      )}
      {stale.length > 0 ? <p role="note" className="font-semibold"><span>Something changed. </span><Link className={linkClass} href={`/producer/events/${eventId}?tab=scoring`}>Work out placings again</Link><span> before you pay: </span>{stale.join(", ")}</p>
        : name ? <PayHandForm eventId={eventId} payee={d.payee_key} rowId={rowId} name={name} left={left > 0 ? (left / CENTS).toFixed(2) : null} />
        : <p className="text-[15.5px]"><Link className={linkClass} href={`/producer/events/${eventId}?tab=scoring`}>Name this person under Scoring</Link> before you hand over money.</p>}
    </li>
  );
}

/** The Money tab's first part: who won what, and what has been handed to them. */
export async function PayRiders({ eventId, tz }: { eventId: string; tz: string }) {
  const due = await payoutsDue(eventId);
  return (
    <div className="grid gap-6">
      <Section id="payouts" title="Pay riders" sub="This is your record. HorseGPT doesn't send money.">
        {due.failed ? <ErrorState title="Winnings can't be read right now" body="Nothing is lost. Try again in a minute." />
          : !due.rows.length ? <Line>No prize money yet. It shows here after you finalize a class under Scoring.</Line> : (
            <>
              <p><Link className={linkClass} href={`/print/checks/${eventId}`}>Print checks</Link></p>
              <ul className="grid gap-3">{due.rows.map((d, i) => <Person key={d.payee_key} d={d} eventId={eventId} rowId={`pay-${i}`} />)}</ul>
            </>
          )}
      </Section>
      <PayChecks eventId={eventId} tz={tz} />
    </div>
  );
}
