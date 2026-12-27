import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/entities/bits";
import { longDate, shortDate } from "@/lib/care-dates";
import { dollars, facts } from "@core/forms/show";
import { MoreBox } from "@core/ui/more-box";
import { inBook } from "@features/money";
import { pickBook } from "@features/money/server";
import { PER, RUN, wordOf } from "../config/limits";
import { loadPerson, type PaidLine } from "../services/load-person";
import { AgreementsPart } from "./agreements-part";
import { hoursWords, Part, Row } from "./bits";
import { CreditsPart } from "./credits-part";
import { CrewBadges } from "./crew-badges";
import { PaperList } from "./paper-list";
import { CrewSwitch, NoPay, PartFailed, Shell, type AskedBook } from "./shell";
import { TermsForm } from "./terms-form";

export const personMetadata: Metadata = { title: "Crew" };
type Props = AskedBook & { params: Promise<{ id: string }> };

function PaidList({ lines }: { lines: PaidLine[] }) {
  if (!lines.length) return <p className="text-muted">They haven&apos;t been on a pay run yet.</p>;
  return (
    <ul className="grid gap-2">{lines.map((l) => (
      <Row key={l.id}>
        <p className="font-semibold">{longDate(l.crew_runs.from_on)} to {longDate(l.crew_runs.through_on)}: {dollars(l.total_cents)}</p>
        <p className="text-[15px] text-muted">{facts(l.crew_runs.status === "paid" && !l.paid_id ? RUN.taken_back : wordOf(RUN, l.crew_runs.status), Number(l.hours) > 0 && hoursWords(l.hours), Number(l.overtime_hours) > 0 && `${Number(l.overtime_hours)} overtime`, Number(l.double_hours) > 0 && `${Number(l.double_hours)} double`)}</p>
      </Row>))}</ul>
  );
}
async function Body({ params, searchParams }: Props) {
  const [{ id }, sp] = await Promise.all([params, searchParams]), place = await pickBook(sp.book), { book } = place, path = `/crew/people/${encodeURIComponent(id)}`;
  if (!book.canChange) return <Shell title="Crew" tab="crew" path="/crew" place={place}><NoPay /></Shell>;
  const d = await loadPerson(book, id);
  if (!d) notFound();
  if (!d.p) return <Shell title="Crew" tab="crew" path="/crew" place={place}><PartFailed /></Shell>;
  const { p, crew } = d, { t, w } = p, home = d.stays?.filter((s) => s.from_on <= crew.today && (!s.to_on || s.to_on >= crew.today));
  return (
    <Shell title={w.name} tab="crew" path={path} place={{ book, books: [book] }} sub={w.rate_cents > 0 ? `${dollars(w.rate_cents)} ${wordOf(PER, w.pay_by)}` : undefined}>
      <BackLink href={inBook("/crew", book)}>Your crew</BackLink>
      {d.failed && <PartFailed />}
      <div className="flex flex-wrap gap-2"><CrewBadges p={p} /></div>
      <div className="grid gap-1">
        {t?.started_on && <p>{t.ended_on ? `Worked ${longDate(t.started_on)} to ${longDate(t.ended_on)}` : `Started ${longDate(t.started_on)}`}</p>}
        {(t?.emergency_name || t?.emergency_phone) && <p>In an emergency: <span data-no-translate>{t.emergency_name}</span> {t.emergency_phone && <a href={`tel:${t.emergency_phone.replace(/[^\d+]/g, "")}`} className="inline-flex min-h-11 items-center font-semibold" data-no-translate>{t.emergency_phone}</a>}</p>}
        {t?.no_overtime && <p>No overtime is worked out for them: <span data-no-translate>{t.no_overtime_why}</span></p>}
        {home?.map((s) => <p key={s.id}>{`Lives in ${s.crew_housing.name} since ${shortDate(s.from_on, crew.today)}`}{s.charge_cents > 0 && `, ${dollars(s.charge_cents)} a month`}</p>)}
        <p><Link href={inBook(`/money/crew/${w.id}`, book)} className="inline-flex min-h-11 items-center font-semibold underline">Work, pay rate and payments in Money</Link></p>
      </div>
      <MoreBox key={JSON.stringify(t ?? {})} title="Start day, emergency contact and rules"><TermsForm crew={w.id} t={t} /></MoreBox>
      <Part id="papers" title="Papers">{p.papers.length ? <PaperList p={p} today={crew.today} /> : <p className="text-muted">No papers are on the list for them.</p>}</Part>
      {(t?.student || d.agreements.length > 0) && <AgreementsPart crew={w.id} list={d.agreements} today={crew.today} young={p.young} member={Boolean(w.user_id)} />}
      {(t?.student || d.credits.length > 0) && <CreditsPart crew={w.id} list={d.credits} today={crew.today} shown={d.shown} />}
      <Part id="pay" title="Pay runs they were on"><PaidList lines={d.lines} /></Part>
    </Shell>
  );
}
export const PersonPage = (props: Props) => <CrewSwitch>{() => <Body {...props} />}</CrewSwitch>;
