import { Card, EmptyState, PageHeader } from "@core/ui";
import { BackLink, NotOnYet, SectionTitle } from "@/components/learn/parts";
import { LoadFailed } from "@/components/social/states";
import { getCourse } from "@/lib/data/learn";
import { courseHref } from "@/lib/learn-core";
import { courseStats } from "../data/together";
import { plural } from "../domain/program";

function Bar({ value, of }: { value: number; of: number }) {
  const pct = of > 0 ? Math.min(100, Math.round((value / of) * 100)) : 0;
  return <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-soft"><div className="h-full rounded-full bg-teal" style={{ width: `${pct}%` }} /></div>;
}

export async function CourseNumbersPage({ params }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug } = await params;
  const course = await getCourse(slug);
  const c = course.row;
  const back = <BackLink href={courseHref(slug)} label={c?.title ?? "Course"} />;
  const wrap = (body: React.ReactNode) => <div className="mx-auto grid max-w-[760px] gap-5"><div>{back}</div>{body}</div>;
  if (course.state === "missing") return wrap(<NotOnYet what="Courses" />);
  if (course.state === "error") return wrap(<LoadFailed what="this course" href={`${courseHref(slug)}/numbers`} />);
  if (!c?.can_edit) return wrap(<EmptyState title="These numbers are private" body="Only the people who can change a course can see them." action={{ label: "See all courses", href: "/learn" }} />);
  const stats = await courseStats(c.id);
  if (stats.state === "missing") return wrap(<NotOnYet what="Course numbers" />);
  const s = stats.row;
  if (stats.state === "error" || !s) return wrap(<LoadFailed what="the numbers" href={`${courseHref(slug)}/numbers`} />);
  const totals: [string, string][] = [
    ["Started", plural(s.started, "person", "people")],
    ["Finished every lesson", plural(s.finished, "person", "people")],
    ["Certificates", String(s.certificates)],
    ["Quiz tries", s.quiz_percent === null ? String(s.quiz_tries) : `${s.quiz_tries}, ${s.quiz_percent}% right on average`],
    ["Stars", s.stars === null ? "No reviews yet" : `${s.stars} of 5 from ${plural(s.reviews, "review")}`],
    ["Sales", String(s.sales)],
  ];
  const most = Math.max(s.started, ...s.lessons.map((l) => l.opened));
  return wrap(
    <>
      <PageHeader title="Course numbers" sub={c.title} />
      {s.started === 0 && <p className="notice">Nobody has started this course yet. Numbers show up here as people learn.</p>}
      <Card>
        <dl className="grid gap-3 sm:grid-cols-2">
          {totals.map(([k, v]) => <div key={k}><dt className="text-[14.5px] text-muted">{k}</dt><dd className="text-[17px] font-semibold">{v}</dd></div>)}
        </dl>
      </Card>
      <section aria-labelledby="by-lesson">
        <SectionTitle icon="book"><span id="by-lesson">Where learners stop</span></SectionTitle>
        {s.lessons.length === 0 ? <p className="text-muted">This course has no lessons yet.</p> : (
          <ol className="grid gap-3">
            {s.lessons.map((l, i) => (
              <li key={l.id} className="grid gap-1.5 rounded-[16px] border border-line bg-card p-4">
                <p className="font-semibold long-text">{i + 1}. {l.title}</p>
                <p className="text-[14.5px] text-muted">{plural(l.opened, "person", "people")} opened it</p>
                <Bar value={l.opened} of={most} />
                <p className="text-[14.5px] text-muted">{plural(l.done, "person", "people")} finished it</p>
                <Bar value={l.done} of={most} />
              </li>
            ))}
          </ol>
        )}
      </section>
      <section aria-labelledby="by-question">
        <SectionTitle icon="quiz"><span id="by-question">Quiz questions</span></SectionTitle>
        {s.questions.length === 0 ? <p className="text-muted">This course has no quiz questions yet.</p> : (
          <ol className="grid gap-3">
            {s.questions.map((q, i) => (
              <li key={q.id} className="grid gap-1.5 rounded-[16px] border border-line bg-card p-4">
                <p className="font-semibold long-text">{i + 1}. {q.prompt}</p>
                <p className="text-[14.5px] text-muted">{q.right_percent === null ? "No answers yet" : `${q.right_percent}% got it right`}</p>
                {q.right_percent !== null && <Bar value={q.right_percent} of={100} />}
              </li>
            ))}
          </ol>
        )}
      </section>
    </>,
  );
}
