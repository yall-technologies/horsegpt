import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/entities/bits";
import { longDate, ymdIn } from "@/lib/care-dates";
import { Field, Select } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { facts } from "@core/forms/show";
import { Badge } from "@core/ui/badge";
import { MoreBox } from "@core/ui/more-box";
import { SureForm } from "@core/ui/sure-form";
import { inBook } from "@features/money";
import { moveStage } from "../actions/move-stage";
import { removeCrewRow } from "../actions/remove";
import { HIRE_AGAIN, MOVE_TO, STAGE, wordOf } from "../config/limits";
import { clockIn, meetWords } from "../domain/meet";
import { hirePlaces } from "../services/hire-places";
import { loadApplicant } from "../services/load-applicant";
import type { Applicant, Reference } from "../services/rows";
import { ApplicantForm, MeetForm, ReferenceForm } from "./applicant-forms";
import { Name, Options, Part, Row } from "./bits";
import { OffersPart } from "./offers-part";
import { CrewSwitch, PartFailed, Shell, type AskedBook } from "./shell";

export const applicantMetadata: Metadata = { title: "Hiring" };
type Props = AskedBook & { params: Promise<{ id: string }> };
const linkClass = "inline-flex min-h-11 items-center font-semibold underline";

function Contact({ a }: { a: Applicant }) {
  if (!a.phone && !a.email) return null;
  return <p className="flex flex-wrap gap-x-5" data-no-translate>{a.phone && <a href={`tel:${a.phone.replace(/[^\d+]/g, "")}`} className={linkClass}>{a.phone}</a>}{a.email && <a href={`mailto:${a.email}`} className={`${linkClass} long-text`}>{a.email}</a>}</p>;
}
function References({ who, list }: { who: string; list: Reference[] }) {
  return (
    <Part id="references" title="References">
      {list.length > 0 && <ul className="grid gap-3">{list.map((r) => (
        <Row key={r.id}>
          <h3><Name>{r.name}</Name></h3>
          {r.relation && <p className="text-[15px] text-muted long-text" data-no-translate>{r.relation}</p>}
          {r.phone && <p><a href={`tel:${r.phone.replace(/[^\d+]/g, "")}`} className={linkClass} data-no-translate>{r.phone}</a></p>}
          <p>{facts(r.called_on ? `Called ${longDate(r.called_on)}` : "Not called yet", r.hire_again && `Would hire them again: ${wordOf(HIRE_AGAIN, r.hire_again)?.toLowerCase()}`)}</p>
          {r.said && <p className="long-text whitespace-pre-line" data-no-translate>{r.said}</p>}
          <MoreBox key={JSON.stringify(r)} title="Change, or write down the call"><div className="grid gap-4"><ReferenceForm who={who} r={r} /><SureForm action={removeCrewRow} hidden={{ id: r.id, what: "reference" }} label="Remove" sure="Tap again to remove" /></div></MoreBox>
        </Row>))}</ul>}
      <MoreBox key={list.length} title="Add a reference"><ReferenceForm who={who} /></MoreBox>
    </Part>
  );
}
async function Body({ params, searchParams }: Props) {
  const [{ id }, sp] = await Promise.all([params, searchParams]), [d, places] = await Promise.all([loadApplicant(id), hirePlaces(sp.book)]);
  if (!d) notFound();
  const { person: a, tz } = d, book = places.books.find((b) => b.barnId === (a?.barn_id ?? null)) ?? places.book, place = { book, books: [book] };
  if (!a) return <Shell title="Hiring" tab="hiring" path="/crew/hiring" place={place}><PartFailed /></Shell>;
  return (
    <Shell title={a.name} tab="hiring" path={`/crew/hiring/${a.id}`} place={place} sub={a.for_job ? <span data-no-translate>{a.for_job}</span> : undefined}>
      <BackLink href={inBook("/crew/hiring", book)}>Everybody who asked</BackLink>
      {d.failed && <PartFailed />}
      <div className="grid gap-2">
        <div><Badge tone={a.stage === "hired" ? "ok" : "neutral"}>{wordOf(STAGE, a.stage)}</Badge></div>
        <Contact a={a} />
        {a.crew_id && <p><Link href={inBook(`/crew/people/${a.crew_id}`, book)} className={linkClass}>Open their crew page</Link></p>}
        {a.notes && <p className="long-text whitespace-pre-line" data-no-translate>{a.notes}</p>}
      </div>
      {!a.crew_id && <MoreBox key={a.stage} title="Move them along"><ActionForm action={moveStage} submit="Move" variant="secondary" hidden={{ id: a.id }}><Field label="Stage" htmlFor="stage"><Select id="stage" name="stage" defaultValue={a.stage in MOVE_TO ? a.stage : "new"}><Options list={MOVE_TO} /></Select></Field></ActionForm></MoreBox>}
      {!a.crew_id && <Part id="interview" title="Interview">
        {a.meet_at ? <p>{meetWords(a.meet_at, tz)}{a.meet_where && <span className="block long-text" data-no-translate>{a.meet_where}</span>}</p> : <p className="text-muted">No interview set.</p>}
        <MoreBox key={`${a.meet_at}${a.meet_where}`} title={a.meet_at ? "Move or cancel it" : "Set an interview"}><MeetForm a={a} day={a.meet_at ? ymdIn(a.meet_at, tz) : ""} time={a.meet_at ? clockIn(a.meet_at, tz) : ""} /></MoreBox>
      </Part>}
      <References who={a.id} list={d.refs} />
      <OffersPart a={a} offers={d.offers} book={book.key} />
      <MoreBox key={`edit-${a.name}${a.phone}${a.email}${a.for_job}${a.notes}`} title="Change their details"><div className="grid gap-4"><ApplicantForm a={a} barnId={null} />
        <SureForm action={removeCrewRow} hidden={{ id: a.id, what: "applicant" }} label="Delete them, their references and offers" sure="Tap again to delete" /></div></MoreBox>
    </Shell>
  );
}
export const ApplicantPage = (props: Props) => <CrewSwitch>{() => <Body {...props} />}</CrewSwitch>;
