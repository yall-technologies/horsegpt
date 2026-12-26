import Link from "next/link";
import { Badge, EmptyState, PageHeader } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { BackLink, NotOnYet, ProgressBar, SectionTitle } from "@/components/learn/parts";
import { listCourses } from "@/lib/data/learn";
import { courseHref } from "@/lib/learn-core";
import { assignCourse, removeAssignment } from "../actions/together";
import { assignments, assignTeams, type AssignTeam, type Assignment } from "../data/together";
import { learnSwitches } from "../data/switches";
import { dayWords } from "../domain/together";
import { Fold } from "./fold";
import { PeoplePicker } from "./people-picker";
import { QuickForm } from "./quick-form";

const HERE = "/learn/assigned";
const NOTE_MAX = 400;

function Row({ a, manage }: { a: Assignment; manage?: boolean }) {
  return (
    <li className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
      {manage && <p className="font-semibold long-text">{a.person}</p>}
      <Link href={courseHref(a.course_slug)} className="inline-flex min-h-11 items-center font-bold long-text">{a.course_title}</Link>
      <p className="flex flex-wrap items-center gap-2 text-[14px] text-muted long-text">
        {!manage && <span>From {a.barn_name}</span>}
        <span>{a.due_on ? `Due ${dayWords(a.due_on)}` : "No due date"}</span>
        {a.late && <Badge tone="danger">Late</Badge>}
      </p>
      {a.note && <p className="text-[15px] long-text">{a.note}</p>}
      <ProgressBar done={a.done} total={a.lessons} label={`Progress in ${a.course_title}${manage ? ` for ${a.person}` : ""}`} />
      {manage && <QuickForm action={removeAssignment} hidden={{ id: a.id }} label="Take off" confirm="Tap again to take off" variant="ghost" size="sm" />}
    </li>
  );
}

function TeamBoard({ team, rows, courses, chosen }: { team: AssignTeam; rows: Assignment[]; courses: { id: string; title: string }[]; chosen: string }) {
  const id = team.barn_id;
  return (
    <section aria-labelledby={`team-${id}`} className="grid gap-3">
      <SectionTitle><span id={`team-${id}`} className="long-text">{team.name}</span></SectionTitle>
      <Fold label="Assign a course" open={Boolean(chosen)}>
        {courses.length === 0 ? <p>There are no courses to assign yet. <Link href="/learn/new?kind=course">Make a course</Link></p> : (
          <QuickForm action={assignCourse} hidden={{ barn_id: id }} label="Assign" busyLabel="Assigning…">
            <div className="field"><label htmlFor={`course-${id}`}>Course</label>
              <select id={`course-${id}`} name="course_id" className="input" required defaultValue={chosen}>
                <option value="" disabled>Pick a course</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select></div>
            <PeoplePicker group={`who-${id}`} people={team.people} />
            <div className="field"><label htmlFor={`due-${id}`}>Due date (optional)</label><input id={`due-${id}`} name="due_on" type="date" className="input" /></div>
            <div className="field"><label htmlFor={`note-${id}`}>Note (optional)</label><textarea id={`note-${id}`} name="note" rows={2} maxLength={NOTE_MAX} className="input resize-y py-3" /></div>
          </QuickForm>
        )}
      </Fold>
      <h3 className="text-[17px]">Who has done what</h3>
      {rows.length === 0 ? <p className="text-muted">Nothing assigned yet. Use &ldquo;Assign a course&rdquo; above.</p>
        : <ul className="grid gap-3">{rows.map((a) => <Row key={a.id} a={a} manage />)}</ul>}
    </section>
  );
}

export async function AssignedPage({ searchParams }: { searchParams: Promise<{ course?: string }> }) {
  const { course = "" } = await searchParams;
  const sw = await learnSwitches();
  const back = <BackLink href="/learn" label="Learn" />;
  if (!sw.assign) return <div className="mx-auto max-w-[760px]">{back}<NotOnYet what="Assigned courses" /></div>;
  const [list, teams] = await Promise.all([assignments(), assignTeams()]);
  if (list.state === "missing" || teams.state === "missing") return <div className="mx-auto max-w-[760px]">{back}<NotOnYet what="Assigned courses" /></div>;
  const courses = teams.rows.length > 0 ? await listCourses(null) : null;
  const options = courses?.rows.map((c) => ({ id: c.id, title: c.title })) ?? [];
  const chosen = options.some((c) => c.id === course) ? course : "";
  const mine = list.rows.filter((a) => a.mine);
  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      <div>{back}<PageHeader title="Assigned courses" sub="Courses a barn or team asked people to take." /></div>
      {list.state === "error" ? <LoadFailed what="assigned courses" href={HERE} /> : (
        <section aria-labelledby="mine">
          <SectionTitle><span id="mine">For you</span></SectionTitle>
          {mine.length === 0 ? <EmptyState title="Nothing assigned to you" body="Pick any course you like." action={{ label: "See all courses", href: "/learn" }} />
            : <ul className="grid gap-3">{mine.map((a) => <Row key={a.id} a={a} />)}</ul>}
        </section>
      )}
      {(teams.state === "error" || courses?.state === "error") && <LoadFailed what="your teams" href={HERE} />}
      {list.state === "ok" && teams.rows.map((t) => (
        <TeamBoard key={t.barn_id} team={t} courses={options} chosen={chosen} rows={list.rows.filter((a) => a.barn_id === t.barn_id && a.can_manage)} />
      ))}
    </div>
  );
}
