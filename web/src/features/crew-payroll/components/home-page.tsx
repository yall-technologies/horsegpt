import type { Metadata } from "next";
import Link from "next/link";
import { dollars, facts } from "@core/forms/show";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { MoreBox } from "@core/ui/more-box";
import { inBook } from "@features/money";
import { PersonSheet, pickBook } from "@features/money/server";
import { barnTeam } from "@/lib/data/barn-team";
import { PER, STATES, WEEK_DAY, WORK_KIND_SHORT, wordOf } from "../config/limits";
import { loadCrew, type CrewPerson } from "../services/load-crew";
import { openRun } from "../services/open-run";
import { Name, Part, Row } from "./bits";
import { SetupForm } from "./setup-form";
import { CrewSwitch, NoPay, PartFailed, Shell, type AskedBook, type Place } from "./shell";

export const homeMetadata: Metadata = { title: "CrewPay" };

export function CrewBadges({ p }: { p: CrewPerson }) {
  return (
    <>
      {p.w.worker_type !== "employee" && <Badge>{p.w.worker_type === "trade" ? "Vet, farrier or other trade" : "Contractor"}</Badge>}
      {p.w.worker_type === "employee" && <Badge>Employee</Badge>}
      {p.young && <Badge tone="warn">Under 18</Badge>}
      {p.t?.h2a && <Badge>H-2A</Badge>}
      {p.t?.student && <Badge>Working student</Badge>}
    </>
  );
}
function People({ list, place }: { list: CrewPerson[]; place: Place }) {
  return (
    <ul className="grid gap-3">
      {list.map((p) => (
        <Row key={p.w.id}>
          <div className="flex flex-wrap items-center gap-2">
            <Link href={inBook(`/crew/people/${p.w.id}`, place.book)} className="inline-flex min-h-12 min-w-0 items-center text-[17px] font-semibold underline"><Name>{p.w.name}</Name></Link>
            <CrewBadges p={p} />
          </div>
          <p className="text-[15px] text-muted">{p.w.rate_cents > 0 ? `${dollars(p.w.rate_cents)} ${wordOf(PER, p.w.pay_by)}` : "No pay set"}</p>
          {p.open > 0 && <p className="text-[15px] font-semibold">{p.open === 1 ? "1 paper needs a look" : `${p.open} papers need a look`}</p>}
        </Row>
      ))}
    </ul>
  );
}
async function Body({ searchParams }: AskedBook) {
  const place = await pickBook((await searchParams).book), { book } = place;
  const frame = (children: React.ReactNode, action?: React.ReactNode) => <Shell title="CrewPay" sub="Hire people, check their hours and work out what you owe them." tab="crew" path="/crew" place={place} action={action}>{children}</Shell>;
  if (!book.canChange) return frame(<NoPay />);
  const [d, team, run] = await Promise.all([loadCrew(book), book.barnId ? barnTeam(book.barnId) : null, openRun(book)]);
  const taken = new Set([...d.here, ...d.away].map((p) => p.w.user_id));
  const add = <PersonSheet barnId={book.barnId} team={(team?.rows ?? []).filter((m) => !taken.has(m.user_id)).map((m) => ({ userId: m.user_id, name: m.display_name }))} />;
  return frame(<>
    {d.failed && <PartFailed />}
    {run && <p className="rounded-[14px] border border-gold-line bg-gold-soft px-4 py-3">{run.status === "approved" ? "A pay run is approved and waiting to be paid." : "A pay run is being worked out."} <Link href={inBook("/crew/pay-run", book)} className="inline-flex min-h-11 items-center font-semibold underline">Open the pay run</Link></p>}
    {d.setup ? (
      <MoreBox key={`${d.setup.work_state}${d.setup.work_kind}${d.setup.week_starts}`} title={facts(wordOf(STATES, d.setup.work_state), wordOf(WORK_KIND_SHORT, d.setup.work_kind), `week starts ${WEEK_DAY[d.setup.week_starts as keyof typeof WEEK_DAY]}`)}><SetupForm barnId={book.barnId} setup={d.setup} /></MoreBox>
    ) : <Part id="setup" title="Where does your crew work?"><p className="text-muted">Overtime is worked out from these three answers.</p><SetupForm barnId={book.barnId} /></Part>}
    <Part id="people" title="Your crew">
      {d.here.length === 0 ? <EmptyState icon="profiles" title="Nobody on your crew yet" body="Add somebody you already pay, or start with people who want a job.">{add}<ButtonLink href={inBook("/crew/hiring", book)}>Go to hiring</ButtonLink></EmptyState> : <People list={d.here} place={place} />}
    </Part>
    {d.away.length > 0 && <MoreBox title="People you put away" count={d.away.length}><People list={d.away} place={place} /></MoreBox>}
  </>, d.here.length ? add : undefined);
}
export const HomePage = (props: AskedBook) => <CrewSwitch>{() => <Body {...props} />}</CrewSwitch>;
