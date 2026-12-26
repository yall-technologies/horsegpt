import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { readLiveFlag } from "@core/policy/live-flag";
import { liveNumbers, liveText } from "@core/policy/live";
import { getTz } from "@core/config/tz";
import { longDate, todayIn } from "@/lib/care-dates";
import { pickBook } from "../data/books";
import { YMD } from "../config/money-limits";
import { crewOfBook, workOfPerson } from "../data/crew";
import { inBook } from "../domain/book";
import { dollars } from "../domain/dollars";
import { PAID_HOW, type PaidHow } from "../domain/line";
import { NOT_PAYROLL, WORKER_TYPES, WORK_WORDS } from "../domain/crew";
import { mayNeed1099, paidInYear, sumCents } from "../domain/crew-totals";
import { MoneyFrame } from "./money-frame";
import { ActButton } from "./act-button";
import { PaySheet, PersonSheet, WorkSheet } from "./crew-forms";
import { YearPaid } from "./crew-bits";
import { crewAwayAction } from "../actions/crew-away-action";
import { crewClockAction } from "../actions/crew-clock-action";
import { crewUnpayAction } from "../actions/crew-unpay-action";
import { workRemoveAction } from "../actions/work-remove-action";

export async function CrewPersonPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ book?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [{ book, books }, on] = await Promise.all([pickBook(sp.book), readLiveFlag("money_crew")]);
  const frame = (title: string, children: React.ReactNode) => (
    <MoneyFrame title={title} section="more" path={`/money/crew/${encodeURIComponent(id)}`} book={book} books={books}>{children}</MoneyFrame>
  );
  if (!on) return frame("Crew pay", <p>Crew pay is switched off right now.</p>);
  if (!book.canChange) return frame("Crew pay", <p>Only the person who keeps these books can see crew pay.</p>);

  const today = todayIn(await getTz());
  const year = Number(today.slice(0, YMD.year));
  const [crew, numbers, taxNote] = await Promise.all([
    crewOfBook(book, `${year - 1}-01-01`),
    liveNumbers(["money_1099_dollars", "money_list_shown"] as const),
    liveText("money_tax_note"),
  ]);
  const back = <p><Link href={inBook("/money/crew", book)} className="inline-flex min-h-11 items-center font-semibold">All crew</Link></p>;
  if (crew.state !== "ok") return frame("Crew pay", <ErrorState title="Crew pay didn't load." body="It may be a weak signal. Reload the page to try again." />);
  const p = crew.people.find((x) => x.id === id);
  if (!p) return frame("Crew pay", <>{back}<EmptyState icon="profiles" title="That person isn't in these books" body="They may have been removed, or they belong to another set of books." /></>);

  const { state, work } = await workOfPerson(p.id, numbers.money_list_shown);
  const owed = sumCents(crew.unpaid.filter((w) => w.crewId === p.id));
  const runs = crew.runs.filter((r) => r.crewId === p.id);
  const words = WORK_WORDS[p.payBy];

  return frame(p.name, (
    <div className="grid gap-5">
      {back}
      <Card className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge>{WORKER_TYPES[p.type]}</Badge>
          {p.away && <Badge tone="warn">Put away</Badge>}
          {p.rateCents > 0 && <span className="text-muted"><span className="num">{dollars(p.rateCents)}</span> <span>{words.per}</span></span>}
          {p.phone && <a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`} className="inline-flex min-h-11 items-center font-semibold" data-no-translate>{p.phone}</a>}
        </div>
        {p.notes && <p className="long-text whitespace-pre-line text-muted" data-no-translate>{p.notes}</p>}
        <p><span>Owed now</span>: <span className="num text-[28px] font-semibold" data-testid="crew-owed">{dollars(owed)}</span></p>
        {[year, year - 1].map((y) => {
          const paid = paidInYear(runs, p.id, y);
          return <YearPaid key={y} year={y} cents={paid} flag={mayNeed1099(p, paid, numbers.money_1099_dollars)} formOnFile={p.formOnFile} />;
        })}
        <div className="flex flex-wrap items-start gap-3">
          <WorkSheet person={p} today={today} />
          <PaySheet crewId={p.id} today={today} />
          <PersonSheet person={p} barnId={book.barnId} />
          {p.userId && book.barnId && p.payBy === "hour" && <ActButton action={crewClockAction} fields={{ crew: p.id }} label="Bring in clocked hours" about={p.name} />}
          <ActButton action={crewAwayAction} fields={{ id: p.id, away: p.away ? "no" : "yes" }} label={p.away ? "Bring back" : "Put away"} sure={p.away ? undefined : "Tap again to put away"} about={p.name} />
        </div>
      </Card>

      <section aria-labelledby="crew-work" className="grid gap-2">
        <h2 id="crew-work">Work</h2>
        {state !== "ok" ? <ErrorState title="Work didn't load." body="Reload the page to try again." /> : work.length === 0 ? <p className="text-muted">Nothing written down yet.</p> : (
          <ul className="grid gap-2">
            {work.map((w) => (
              <li key={w.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[14px] border border-line bg-card px-4 py-3">
                <span className="num text-muted">{longDate(w.day)}</span>
                <span className="long-text min-w-0 basis-full sm:flex-1"><span className="num">{w.qty}</span> × <span className="num">{dollars(w.rateCents)}</span>{w.what && <span className="block text-[14.5px] text-muted" data-no-translate>{w.what}</span>}</span>
                <Badge tone={w.paid ? "ok" : "warn"}>{w.paid ? "Paid" : "Not paid yet"}</Badge>
                <span className="num text-[18px] font-semibold">{dollars(w.cents)}</span>
                {!w.paid && <ActButton action={workRemoveAction} fields={{ id: w.id }} label="Remove" sure="Tap again to remove" about={`${longDate(w.day)} ${dollars(w.cents)}`} />}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="crew-paid" className="grid gap-2">
        <h2 id="crew-paid">Payments since the start of last year</h2>
        {runs.length === 0 ? <p className="text-muted">No pay written down yet.</p> : (
          <ul className="grid gap-2">
            {runs.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[14px] border border-line bg-card px-4 py-3">
                <span className="num text-muted">{longDate(r.paidOn)}</span>
                <span className="min-w-0 basis-full sm:flex-1">{r.how ? PAID_HOW[r.how as PaidHow] : ""}</span>
                <span className="num text-[18px] font-semibold">{dollars(r.cents)}</span>
                <ActButton action={crewUnpayAction} fields={{ run: r.id }} label="Take back" sure="Tap again to take back" about={`${longDate(r.paidOn)} ${dollars(r.cents)}`} />
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="max-w-prose text-muted">{NOT_PAYROLL}</p>
      {taxNote && <p className="max-w-prose text-[14.5px] text-muted">{taxNote}</p>}
    </div>
  ));
}
