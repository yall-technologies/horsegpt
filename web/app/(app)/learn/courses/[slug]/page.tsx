import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { resetCourseAction } from "@/app/(app)/learn/actions";
import { ActionButton } from "@/components/learn/action-button";
import { Crumb, LoadFailed } from "@/components/learn/parts";
import { buttonClass } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { getCourse } from "@/lib/data/learn";
import { getMe } from "@/lib/supabase/server";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { course } = await getCourse((await params).slug);
  return { title: course?.title ?? "Course" };
}

const longDay = (iso: string) => new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric" }).format(new Date(iso));

export default async function CoursePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [{ course, state }, me] = await Promise.all([getCourse(slug), getMe()]);
  if (state === "error") return <><Crumb href="/learn/courses" label="Courses" /><LoadFailed what="This course" /></>;
  if (!course) notFound();
  const p = course.progress;
  return (
    <>
      <Crumb href="/learn/courses" label="Courses" />
      <PageHeader title={course.title} sub={course.summary} />
      {p.complete && p.completedAt && (
        <section aria-labelledby="cert" className="mb-6 grid justify-items-center gap-2 rounded-[20px] border-2 border-gold-line bg-gold-soft px-6 py-8 text-center">
          <span aria-hidden="true" className="grid h-14 w-14 place-items-center rounded-full bg-gold text-ink"><Icon name="ribbon" size={30} /></span>
          <p className="text-[14px] font-semibold uppercase tracking-wide text-gold-ink">Course finished</p>
          <h2 id="cert" className="text-[24px]">{course.title}</h2>
          <p className="text-[17px]">{me ? `${me.firstName} ${me.lastName}` : "You"} finished all {p.total} lessons</p>
          <p className="text-muted">on {longDay(p.completedAt)} · HorseGPT Learn</p>
          <p className="max-w-prose text-[14px] text-muted">A record of a course you took on HorseGPT. It isn&apos;t a qualification from a school or association.</p>
        </section>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="min-w-[200px] flex-1">
          <p className="mb-1 font-semibold">{p.done} of {p.total} lessons done</p>
          <div className="h-2 overflow-hidden rounded-full bg-soft" role="progressbar" aria-label="Course progress" aria-valuenow={p.percent} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-teal" style={{ width: `${p.percent}%` }} />
          </div>
        </div>
        {!p.complete && p.resume && (
          <Link href={`/learn/courses/${course.slug}/${p.resume.position}`} className={buttonClass("primary")}>
            {p.started ? `Keep going: lesson ${p.resume.position}` : "Start lesson 1"}
          </Link>
        )}
      </div>
      <ol className="grid gap-2">
        {course.lessons.map((l) => (
          <li key={l.id}>
            <Link href={`/learn/courses/${course.slug}/${l.position}`}
              className="flex min-h-14 items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-side hover:text-ink">
              <span aria-hidden="true" className={cx("grid h-9 w-9 shrink-0 place-items-center rounded-full border-[1.5px] font-bold",
                l.done ? "border-ok bg-ok-soft text-ok" : "border-line text-muted")}>{l.done ? <Icon name="check" size={18} /> : l.position}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{l.title}</span>
                <span className="block text-[14px] text-muted">{l.done ? "Done" : "Not done yet"} · {l.minutes} min</span>
              </span>
              <Icon name="chevronRight" className="text-muted" />
            </Link>
          </li>
        ))}
      </ol>
      {p.started && (
        <div className="mt-6"><ActionButton run={resetCourseAction.bind(null, course.slug)} label="Start the course again" icon="retry" confirm="Tap again to clear your progress" /></div>
      )}
    </>
  );
}
