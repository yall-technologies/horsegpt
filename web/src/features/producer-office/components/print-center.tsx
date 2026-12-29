import Link from "next/link";
import { eventClasses } from "@/lib/data/producer";
import { ErrorState } from "@core/ui/error-state";
import { Line, Section, cardClass, summaryClass } from "./section";

const forEvent = (id: string) => [
  [`/print/day/${id}`, "Day sheet"], [`/print/backs/${id}`, "Back numbers"], [`/print/stalls/${id}`, "Stall cards"],
  [`/print/results/${id}`, "Results"], [`/print/checks/${id}`, "Checks"], [`/print/thanks/${id}`, "Thank-you notes"],
] as const;

/** Everything the office can put on paper for one event. */
export async function PrintCenter({ eventId }: { eventId: string }) {
  const classes = await eventClasses(eventId);
  return (
    <div className="grid gap-6">
      <Section id="print-event" title="Print for the whole event">
        <ul className="grid gap-2 md:grid-cols-2">
          {forEvent(eventId).map(([href, label]) => (
            <li key={href} className={cardClass}><Link className={summaryClass} href={href}>{label}</Link></li>
          ))}
        </ul>
      </Section>
      <Section id="print-class" title="Print for one class">
        {classes.state === "error" ? <ErrorState title="Classes can't be read right now" body="Try again in a minute." />
          : !classes.rows.length ? <Line>Add a class to print its order of go and judge cards.</Line>
          : (
            <ul className="grid gap-2">
              {classes.rows.map((c) => (
                <li key={c.id} className={cardClass}>
                  <h3 className="text-[17px]">{c.name}</h3>
                  <div className="flex flex-wrap gap-x-6">
                    <Link className={summaryClass} href={`/print/draw/${c.id}`}>Order of go<span className="sr-only">: {c.name}</span></Link>
                    <Link className={summaryClass} href={`/print/judges/${c.id}`}>Judge cards<span className="sr-only">: {c.name}</span></Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
      </Section>
    </div>
  );
}
