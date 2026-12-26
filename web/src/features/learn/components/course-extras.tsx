import Link from "next/link";
import { Card } from "@core/ui";
import { NotOnYet, SectionTitle } from "@/components/learn/parts";
import { LoadFailed } from "@/components/social/states";
import type { Course } from "@/lib/data/learn";
import { courseHref } from "@/lib/learn-core";
import { CoursePrograms } from "./course-programs";
import { CourseReviews } from "./course-reviews";
import { QuickForm } from "./quick-form";
import { ReportItem } from "./report-item";
import { When } from "./when";
import { claimCertificate } from "../actions/study";
import { followTeacher } from "../actions/together";
import { certificateState, decks } from "../data/study";
import { learnSwitches } from "../data/switches";
import { courseMore, liveLessons, type CourseMore } from "../data/together";
import { certificateLeft, dayWords, plural } from "../domain/program";

/** Says a team asked you to take this course. Shows nothing otherwise. */
export async function AssignedNotice({ course }: { course: Course }) {
  const [on, more] = await Promise.all([learnSwitches(), courseMore(course.id)]);
  const list = on.assign ? more.row?.assigned ?? [] : [];
  if (!list.length) return null;
  return (
    <div className="notice grid gap-2">
      {list.map((a, i) => (
        <div key={i}>
          <p className="font-semibold long-text">{a.barn} asked you to take this course{a.due_on ? ` by ${dayWords(a.due_on)}` : ""}.</p>
          {a.note && <p className="whitespace-pre-line long-text">{a.note}</p>}
        </div>
      ))}
    </div>
  );
}

function TeacherLine({ course, more, reviewsOn }: { course: Course; more: CourseMore; reviewsOn: boolean }) {
  const id = more.teacher_id;
  return (
    <Card className="grid gap-2">
      <p className="long-text">
        <span className="text-muted">Taught by </span>
        {id ? <Link href={`/learn/teachers/${id}`} className="inline-flex min-h-11 items-center font-semibold">{course.author_name}</Link> : <span className="font-semibold">HorseGPT</span>}
      </p>
      <p className="text-[15px] text-muted">
        {reviewsOn && more.stars !== null && `${more.stars} of 5 stars · ${plural(more.reviews, "review")} · `}{plural(more.learners, "learner")}
      </p>
      {id && !course.mine && (
        <QuickForm action={followTeacher} hidden={{ teacher_id: id, on: more.following ? "0" : "1" }} label={more.following ? "Stop following" : "Follow"} variant="secondary" size="sm" />
      )}
    </Card>
  );
}

async function CertificateSection({ course }: { course: Course }) {
  const cert = await certificateState(course.id);
  if (cert.state === "error") return <LoadFailed what="your certificate" href={courseHref(course.slug)} />;
  const s = cert.row;
  if (!s || (!s.code && !s.lessons)) return null;
  const left = certificateLeft(s);
  return (
    <section aria-labelledby="certificate-h">
      <SectionTitle><span id="certificate-h">Certificate</span></SectionTitle>
      <Card className="grid gap-2">
        {s.code ? (
          <Link href={`/learn/certificates/${s.code}`} className="inline-flex min-h-12 items-center font-semibold">See your certificate</Link>
        ) : (
          <>
            {left.map((line) => <p key={line}>{line}</p>)}
            {s.quiz && s.best_percent !== null && left.length === 0 && <p className="text-muted">Your best quiz score is {s.best_percent}%. You need {s.need_percent}%.</p>}
            {s.ready && <QuickForm action={claimCertificate} hidden={{ course_id: course.id }} label="Get my certificate" busyLabel="Getting it…" variant="secondary" />}
          </>
        )}
      </Card>
    </section>
  );
}

async function LiveSection({ course }: { course: Course }) {
  const live = await liveLessons({ course: course.id });
  if (live.state === "error") return <LoadFailed what="the live lessons" href={courseHref(course.slug)} />;
  const rows = live.rows.filter((l) => !l.cancelled);
  if (!rows.length) return null;
  return (
    <section aria-labelledby="live-h">
      <SectionTitle><span id="live-h">Live lessons</span></SectionTitle>
      <ul className="grid gap-2">
        {rows.map((l) => (
          <li key={l.id}>
            <Link href={`/learn/live/${l.id}`} className="grid min-h-14 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
              <span className="font-semibold long-text">{l.title}</span>
              <span className="text-[14.5px] text-muted"><When iso={l.starts_at} />{l.over ? " · over" : ""}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function DeckSection({ course }: { course: Course }) {
  const list = await decks({ course: course.id });
  if (list.state === "error") return <LoadFailed what="the cards" href={courseHref(course.slug)} />;
  if (!list.rows.length) return null;
  return (
    <section aria-labelledby="cards-h">
      <SectionTitle><span id="cards-h">Study cards</span></SectionTitle>
      <ul className="grid gap-2">
        {list.rows.map((d) => (
          <li key={d.id}>
            <Link href={`/learn/cards/${d.id}`} className="grid min-h-14 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
              <span className="font-semibold long-text">{d.title}</span>
              <span className="text-[14.5px] text-muted">{plural(d.card_count, "card")}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Everything under a course besides its lessons and quiz. */
export async function CourseExtras({ course, lessonCount }: { course: Course; lessonCount: number }) {
  const [on, more] = await Promise.all([learnSwitches(), courseMore(course.id)]);
  if (more.state === "missing") return <NotOnYet what="More about this course" />;
  return (
    <div className="grid gap-5">
      {more.state === "error" && <LoadFailed what="the teacher" href={courseHref(course.slug)} />}
      {more.row && <TeacherLine course={course} more={more.row} reviewsOn={on.reviews} />}
      {on.certificates && lessonCount > 0 && <CertificateSection course={course} />}
      <CoursePrograms courseId={course.id} slug={course.slug} />
      {on.live && <LiveSection course={course} />}
      <DeckSection course={course} />
      {on.reviews && <CourseReviews course={course} />}
      {!course.mine && <ReportItem kind="course" id={course.id} what="this course" />}
    </div>
  );
}
