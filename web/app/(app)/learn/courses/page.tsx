import type { Metadata } from "next";
import Link from "next/link";
import { LearnTabs, LoadFailed, NotOnYet } from "@/components/learn/parts";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { listCourses } from "@/lib/data/learn";

export const metadata: Metadata = { title: "Courses" };

export default async function CoursesPage() {
  const res = await listCourses();
  return (
    <>
      <PageHeader title="Learn" sub="Short courses you can read or listen to. Your progress is saved, so you can stop any time." />
      <LearnTabs current="courses" />
      {res.state === "missing" ? <NotOnYet what="Courses" /> : res.state === "error" ? <LoadFailed what="Courses" /> : res.rows.length === 0 ? (
        <EmptyState icon="book" title="No courses yet" body="New courses are on the way." />
      ) : (
        <ul className="grid gap-3.5 md:grid-cols-2">
          {res.rows.map((c) => {
            const p = c.progress;
            const minutes = c.lessons.reduce((s, l) => s + l.minutes, 0);
            return (
              <li key={c.id} className="grid content-between gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
                <div className="grid gap-2">
                  <h2 className="text-[18px]"><Link href={`/learn/courses/${c.slug}`} className="text-ink no-underline hover:underline">{c.title}</Link></h2>
                  <p className="text-muted">{c.summary}</p>
                  <p className="flex flex-wrap gap-1.5">
                    <Badge>{c.lessons.length} lessons · about {minutes} min</Badge>
                    {p.complete ? <Badge tone="ok">Finished</Badge> : p.started ? <Badge tone="teal">{p.percent}% done</Badge> : null}
                  </p>
                </div>
                <div className="grid gap-3">
                  <div className="h-2 overflow-hidden rounded-full bg-soft" role="progressbar" aria-label={`${c.title} progress`} aria-valuenow={p.percent} aria-valuemin={0} aria-valuemax={100}>
                    <div className="h-full rounded-full bg-teal" style={{ width: `${p.percent}%` }} />
                  </div>
                  <Link href={p.complete ? `/learn/courses/${c.slug}` : `/learn/courses/${c.slug}/${p.resume?.position ?? 1}`}
                    className={buttonClass(p.complete ? "secondary" : "primary", "sm", "justify-self-start")}>
                    {p.complete ? "See your certificate" : p.started ? `Keep going: lesson ${p.resume?.position}` : "Start the course"}
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
