import type { Metadata } from "next";
import Link from "next/link";
import { Field, Select } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { facts } from "@core/forms/show";
import { EmptyState } from "@core/ui/empty-state";
import { MoreBox } from "@core/ui/more-box";
import { inBook } from "@features/money";
import { fromJob } from "../actions/from-job";
import { keysOf, STAGE } from "../config/limits";
import { meetWords } from "../domain/meet";
import { hirePlaces } from "../services/hire-places";
import { loadHiring } from "../services/load-hiring";
import type { Applicant } from "../services/rows";
import { ApplicantForm } from "./applicant-forms";
import { Name, Part, Row } from "./bits";
import { CrewSwitch, PartFailed, Shell, type AskedBook } from "./shell";

export const hiringMetadata: Metadata = { title: "Hiring" };
const DONE = new Set(["hired", "no"]);
function People({ list, tz, link }: { list: Applicant[]; tz: string; link: (id: string) => string }) {
  return (
    <ul className="grid gap-3">{list.map((a) => (
      <Row key={a.id}>
        <Link href={link(a.id)} className="inline-flex min-h-12 min-w-0 items-center text-[17px] font-semibold underline"><Name>{a.name}</Name></Link>
        {(a.for_job || a.meet_at) && <p className="text-[15px] text-muted">{a.for_job && <span data-no-translate>{a.for_job}</span>}{a.for_job && a.meet_at && " · "}{a.meet_at && !DONE.has(a.stage) && <span>Interview {meetWords(a.meet_at, tz)}</span>}</p>}
      </Row>))}</ul>
  );
}
async function Body({ searchParams }: AskedBook) {
  const place = await hirePlaces((await searchParams).book), { book } = place, d = await loadHiring(book);
  const at = (stage: string) => d.people.filter((a) => a.stage === stage), link = (id: string) => inBook(`/crew/hiring/${id}`, book);
  return (
    <Shell title="Hiring" sub="Everybody who asked for a job, and how far along each one is." tab="hiring" path="/crew/hiring" place={place}>
      {d.failed && <PartFailed />}
      {!d.failed && d.people.length === 0 && <EmptyState icon="profiles" title="Nobody has asked for a job yet" body="Post the job, or add somebody who called you." action={{ label: "Post a job", href: "/jobs" }} />}
      {keysOf(STAGE).filter((s) => !DONE.has(s) && at(s).length > 0).map((s) => <Part key={s} id={`stage-${s}`} title={facts(STAGE[s], String(at(s).length))}><People list={at(s)} tz={d.tz} link={link} /></Part>)}
      <MoreBox key={`add-${d.people.length}`} title="Add somebody"><ApplicantForm barnId={book.barnId} /></MoreBox>
      {d.jobs.length > 0 && <MoreBox key={`job-${d.people.length}`} title="Bring in people from your job post">
        <ActionForm action={fromJob} submit="Bring them in" variant="secondary" hidden={book.barnId ? { barn_id: book.barnId } : {}}>
          <Field label="Job post" htmlFor="from-job"><Select id="from-job" name="job_id">{d.jobs.map((j) => <option key={j.id} value={j.id} data-no-translate>{j.title}</option>)}</Select></Field>
        </ActionForm>
      </MoreBox>}
      {(["hired", "no"] as const).map((s) => at(s).length > 0 && <MoreBox key={s} title={STAGE[s]} count={at(s).length}><People list={at(s)} tz={d.tz} link={link} /></MoreBox>)}
    </Shell>
  );
}
export const HiringPage = (props: AskedBook) => <CrewSwitch>{() => <Body {...props} />}</CrewSwitch>;
