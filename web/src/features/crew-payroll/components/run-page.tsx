import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/entities/bits";
import { longDate } from "@/lib/care-dates";
import { dollars, facts } from "@core/forms/show";
import { Badge } from "@core/ui/badge";
import { inBook } from "@features/money";
import { pickBook } from "@features/money/server";
import { PAID_HOW, RUN, wordOf } from "../config/limits";
import { loadRun } from "../services/load-run";
import type { Run } from "../services/rows";
import { Part } from "./bits";
import { RunLineRow } from "./run-line";
import { RunSteps, StartForm } from "./run-steps";
import { CrewSwitch, NoPay, PartFailed, Shell } from "./shell";

export const runMetadata: Metadata = { title: "Pay runs" };
type Props = { searchParams: Promise<{ book?: string; run?: string }> };
const days = (r: Run) => `${longDate(r.from_on)} to ${longDate(r.through_on)}`;
const linkClass = "inline-flex min-h-12 items-center font-semibold underline";

async function Body({ searchParams }: Props) {
  const sp = await searchParams, place = await pickBook(sp.book), { book } = place;
  const frame = (children: React.ReactNode) => <Shell title="Pay runs" sub="Work out what everybody is owed, check it, then pay them yourself. This never sends money and holds back no tax." tab="pay" path="/crew/pay-run" place={place}>{children}</Shell>;
  if (!book.canChange) return frame(<NoPay />);
  const d = await loadRun(book, sp.run), { run } = d;
  const past = d.paid.filter((r) => r.id !== run?.id), sum = d.lines.reduce((n, l) => n + Number(l.total_cents), 0);
  return frame(<>
    {d.failed && <PartFailed />}
    {d.lost && !d.failed && <p>That pay run is gone.</p>}
    {sp.run && <BackLink href={inBook("/crew/pay-run", book)}>All pay runs</BackLink>}
    {run && (
      <Part id="run" title={days(run)}>
        <div className="flex flex-wrap items-center gap-3"><Badge tone={run.status === "draft" ? "neutral" : "ok"}>{wordOf(RUN, run.status)}</Badge>{run.paid_on && <span>{facts(longDate(run.paid_on), wordOf(PAID_HOW, run.paid_how))}</span>}</div>
        <p><span className="text-[22px] font-semibold">{dollars(sum)}</span> {d.lines.length === 1 ? "for 1 person" : `for ${d.lines.length} people`}</p>
        {d.lines.some((l) => l.flags.includes("no_setup")) && <p role="alert">Overtime can&apos;t be worked out yet. <Link href={inBook("/crew#setup", book)} className={linkClass}>Pick your state and the kind of work</Link></p>}
        {d.lines.some((l) => l.flags.includes("hours_waiting")) && run.status === "draft" && <p>Some clocked hours still need your yes. <Link href={inBook("/crew/hours", book)} className={linkClass}>Open the time cards</Link></p>}
        <ul className="grid gap-3">{d.lines.map((l) => <RunLineRow key={l.id} l={l} canChange={run.status === "draft"} back={run.status === "paid" && !l.paid_id} person={inBook(`/crew/people/${l.crew_id}`, book)} />)}</ul>
        {run.status !== "paid" && <RunSteps key={run.status} run={run} today={d.today} />}
      </Part>
    )}
    {!sp.run && !d.open && !d.failed && <Part id="start" title="Start a pay run"><StartForm barnId={book.barnId} from={d.from} today={d.today} /></Part>}
    {!sp.run && past.length > 0 && <Part id="past" title="Paid before"><ul className="grid gap-1">{past.map((r) => <li key={r.id}><Link href={inBook(`/crew/pay-run?run=${r.id}`, book)} className={linkClass}>{days(r)}</Link></li>)}</ul></Part>}
  </>);
}
export const RunPage = (props: Props) => <CrewSwitch>{() => <Body {...props} />}</CrewSwitch>;
