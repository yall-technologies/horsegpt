import Link from "next/link";
import { money } from "@/lib/producer-core";
import { ErrorState } from "@core/ui/error-state";
import { readRows } from "../data/call";
import { settlement, type SettleRow } from "../domain/settle-groups";
import { Section, cardClass, linkClass } from "./section";

const LISTS = [["entries", "Entries"], ["draw", "Draw"], ["results", "Results"], ["money", "Money book"], ["payouts", "Who to pay"], ["settlement", "Settlement"]] as const;

/** The top of the report tab: what came in, what went out, what is open, and the files to keep. */
export async function SettleReport({ eventId }: { eventId: string }) {
  const got = await readRows<SettleRow>("event_settlement", { p_event: eventId });
  const s = settlement(got.rows);
  return (
    <div className="grid gap-6">
      <Section id="settlement" title="Settlement" sub="Added up from what is saved. This is your record. HorseGPT doesn't send money.">
        {got.failed ? <ErrorState title="The settlement can't be made right now" body="Try again in a minute." /> : (
          <>
            {s.openClasses > 0 ? <p role="note" className="rounded-[12px] border border-gold-line bg-gold-soft px-4 py-3 font-semibold"><span className="num">{s.openClasses}</span> {s.openClasses === 1 ? "class isn't final yet, so these numbers will change." : "classes aren't final yet, so these numbers will change."}</p>
              : s.purseGap !== 0 && (
                <p role="note" className="rounded-[12px] border border-error-line bg-error-soft px-4 py-3 font-semibold">
                  {s.purseGap > 0 ? "Check the purses. Money not given to anyone:" : "Check the purses. Results pay this much more than the purses:"} <span className="num">{money(Math.abs(s.purseGap))}</span>
                </p>
              )}
            <div className="grid gap-3 md:grid-cols-2">
              {s.groups.map((g) => (
                <div key={g.title} className={cardClass}>
                  <h3 className="text-[18px]">{g.title}</h3>
                  <dl className="grid gap-1">
                    {g.rows.map((r) => <div key={r.key} className="flex items-baseline justify-between gap-3 border-t border-line pt-1"><dt>{r.label}</dt><dd className="num font-semibold">{money(r.cents)}</dd></div>)}
                  </dl>
                </div>
              ))}
            </div>
          </>
        )}
      </Section>
      <Section id="downloads" title="Download as a spreadsheet">
        <ul className="flex flex-wrap gap-x-5">
          {LISTS.map(([k, l]) => <li key={k}><a className={`${linkClass} inline-flex min-h-11 items-center`} href={`/producer/events/${eventId}/export/${k}`} download>{l}</a></li>)}
        </ul>
        <p><Link className={`${linkClass} inline-flex min-h-11 items-center`} href="/producer/taxes">Tax paperwork list</Link></p>
      </Section>
    </div>
  );
}
