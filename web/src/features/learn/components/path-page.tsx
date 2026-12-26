import Link from "next/link";
import { ButtonLink, EmptyState, PageHeader } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { BackLink, NotOnYet, ProgressBar, SectionTitle } from "@/components/learn/parts";
import { courseHref, isUuid, levelLabel, topicLabel } from "@/lib/learn-core";
import { removePath } from "../actions/together";
import { path } from "../data/together";
import { nextCourse } from "../domain/together";
import { QuickForm } from "./quick-form";
import { ReportItem } from "./report-item";

export async function PathPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const back = <BackLink href="/learn/paths" label="Paths" />;
  const found = isUuid(id) ? await path(id) : null;
  if (found?.state === "missing") return <div className="mx-auto max-w-[760px]">{back}<NotOnYet what="Paths" /></div>;
  if (found?.state === "error") return <div className="mx-auto max-w-[760px]">{back}<LoadFailed what="this path" href={`/learn/paths/${id}`} /></div>;
  const p = found?.row;
  if (!p) {
    return (
      <div className="mx-auto max-w-[760px]">{back}
        <EmptyState title="This path isn&rsquo;t available" body="It may have been deleted, or it&rsquo;s private." action={{ label: "See all paths", href: "/learn/paths" }} />
      </div>
    );
  }
  const next = nextCourse(p.courses);
  const all = p.courses.length > 0 && p.courses.every((c) => c.lessons > 0 && c.done >= c.lessons);
  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      <div>{back}<PageHeader title={p.title} sub={`by ${p.author_name}`} /></div>
      {p.about && <p className="whitespace-pre-line long-text">{p.about}</p>}
      {next && <ButtonLink href={courseHref(next.slug)} variant="primary" className="w-full sm:w-auto sm:justify-self-start">Next course</ButtonLink>}
      {all && <p className="font-semibold text-ok">You finished every course on this path.</p>}

      <section aria-labelledby="courses">
        <SectionTitle icon="book"><span id="courses">Courses, in order</span></SectionTitle>
        {p.courses.length === 0 ? <EmptyState title="No courses to show" body="The courses on this path aren&rsquo;t open to you right now." action={{ label: "See all courses", href: "/learn" }} /> : (
          <ol className="grid gap-3">
            {p.courses.map((c, i) => (
              <li key={c.id} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
                <Link href={courseHref(c.slug)} className="inline-flex min-h-11 items-center font-bold long-text">{i + 1}. {c.title}</Link>
                <p className="text-[14px] text-muted">{topicLabel(c.topic)} · {levelLabel(c.level)}</p>
                <ProgressBar done={c.done} total={c.lessons} label={`Progress in ${c.title}`} />
              </li>
            ))}
          </ol>
        )}
      </section>

      {p.mine ? (
        <section aria-labelledby="yours" className="grid gap-3">
          <SectionTitle><span id="yours">Your path</span></SectionTitle>
          <ButtonLink href={`/learn/paths/${p.id}/edit`} className="w-full sm:w-auto sm:justify-self-start">Edit</ButtonLink>
          <QuickForm action={removePath} hidden={{ id: p.id }} label="Delete path" busyLabel="Deleting…" confirm="Tap again to delete this path" variant="danger" />
        </section>
      ) : <ReportItem kind="path" id={p.id} what="this path" />}
    </div>
  );
}
