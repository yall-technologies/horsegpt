import Link from "next/link";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Badge } from "@core/ui/badge";
import { readLiveFlag } from "@core/policy/live-flag";
import { liveNumbers, liveText } from "@core/policy/live";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import { barnTeam } from "@/lib/data/barn-team";
import { pickBook } from "../data/books";
import { YMD } from "../config/money-limits";
import { crewOfBook } from "../data/crew";
import { inBook } from "../domain/book";
import { dollars } from "../domain/dollars";
import { NOT_PAYROLL, WORKER_TYPES, WORK_WORDS } from "../domain/crew";
import { mayNeed1099, paidInYear, sumCents } from "../domain/crew-totals";
import { MoneyFrame } from "./money-frame";
import { ActButton } from "./act-button";
import { PersonSheet, WorkSheet } from "./crew-forms";
import { YearPaid } from "./crew-bits";
import { crewAwayAction } from "../actions/crew-away-action";

export async function CrewPage({ searchParams }: { searchParams: Promise<{ book?: string }> }) {
  const [{ book, books }, on] = await Promise.all([pickBook((await searchParams).book), readLiveFlag("money_crew")]);
  const frame = (action: React.ReactNode, children: React.ReactNode) => (
    <MoneyFrame title="Crew pay" sub="Hours, days and jobs, and what you owe the people who did them." section="more" path="/money/crew" book={book} books={books} action={action}>{children}</MoneyFrame>
  );
  if (!on) return frame(null, <p>Crew pay is switched off right now.</p>);
  if (!book.canChange) return frame(null, <p>Only the person who keeps these books can see crew pay.</p>);

  const today = todayIn(await getTz());
  const year = Number(today.slice(0, YMD.year));
  const [crew, team, { money_1099_dollars: at }, taxNote] = await Promise.all([
    crewOfBook(book, `${year}-01-01`),
    book.barnId ? barnTeam(book.barnId) : null,
    liveNumbers(["money_1099_dollars"] as const),
    liveText("money_tax_note"),
  ]);
  if (crew.state !== "ok") return frame(null, <ErrorState title="Crew pay didn't load." body="It may be a weak signal. Reload the page to try again." />);

  const taken = new Set(crew.people.map((p) => p.userId));
  const choices = (team?.rows ?? []).filter((m) => !taken.has(m.user_id)).map((m) => ({ userId: m.user_id, name: m.display_name }));
  const add = <PersonSheet barnId={book.barnId} team={choices} />;
  const here = crew.people.filter((p) => !p.away);
  const away = crew.people.filter((p) => p.away);

  return frame(here.length ? add : null, (
    <div className="grid gap-4">
      {here.length === 0 ? (
        <EmptyState icon="profiles" title="Nobody on your crew yet" body="Add a barn hand, a braider or anyone else you pay for work.">{add}</EmptyState>
      ) : (
        <ul className="grid gap-3" aria-label="People you pay">
          {here.map((p) => {
            const owed = sumCents(crew.unpaid.filter((w) => w.crewId === p.id));
            const paid = paidInYear(crew.runs, p.id, year);
            return (
              <li key={p.id} className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="long-text min-w-0 text-[19px]"><Link href={inBook(`/money/crew/${p.id}`, book)} className="inline-flex min-h-11 items-center text-ink" data-no-translate>{p.name}</Link></h2>
                  <Badge>{WORKER_TYPES[p.type]}</Badge>
                  {p.rateCents > 0 && <span className="text-muted"><span className="num">{dollars(p.rateCents)}</span> <span>{WORK_WORDS[p.payBy].per}</span></span>}
                </div>
                <p><span>Owed now</span>: <span className="num text-[22px] font-semibold">{dollars(owed)}</span></p>
                <YearPaid year={year} cents={paid} flag={mayNeed1099(p, paid, at)} formOnFile={p.formOnFile} />
                <div className="flex flex-wrap items-center gap-3">
                  <WorkSheet person={p} today={today} />
                  <Link href={inBook(`/money/crew/${p.id}`, book)} className="inline-flex min-h-11 items-center font-semibold">Work and pay<span className="sr-only" data-no-translate>: {p.name}</span></Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {away.length > 0 && (
        <details className="rounded-[16px] border border-line bg-card px-4">
          <summary className="flex min-h-12 cursor-pointer items-center font-semibold">People you put away</summary>
          <ul className="grid gap-2 pb-4">
            {away.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3">
                <Link href={inBook(`/money/crew/${p.id}`, book)} className="long-text inline-flex min-h-11 min-w-0 flex-1 items-center font-semibold" data-no-translate>{p.name}</Link>
                <ActButton action={crewAwayAction} fields={{ id: p.id, away: "no" }} label="Bring back" about={p.name} />
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="max-w-prose text-muted">{NOT_PAYROLL}</p>
      {taxNote && <p className="max-w-prose text-[14.5px] text-muted">{taxNote}</p>}
    </div>
  ));
}
