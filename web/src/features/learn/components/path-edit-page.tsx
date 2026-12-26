import { Card, EmptyState, PageHeader } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { BackLink, NotOnYet } from "@/components/learn/parts";
import { listCourses } from "@/lib/data/learn";
import { isUuid } from "@/lib/learn-core";
import { path } from "../data/together";
import { PathForm } from "./path-form";

const tooFew = <EmptyState title="You need two courses first" body="A path puts courses in order." action={{ label: "Make a course", href: "/learn/new?kind=course" }} />;

export async function PathNewPage() {
  const courses = await listCourses(null);
  return (
    <div className="mx-auto max-w-[720px]">
      <BackLink href="/learn/paths" label="Paths" />
      <PageHeader title="Make a path" />
      {courses.state === "missing" ? <NotOnYet what="Paths" />
        : courses.state === "error" ? <LoadFailed what="the courses" href="/learn/paths/new" />
        : courses.rows.length < 2 ? tooFew
        : <Card><PathForm courses={courses.rows.map((c) => ({ id: c.id, title: c.title }))} /></Card>}
    </div>
  );
}

export async function PathEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [found, courses] = await Promise.all([isUuid(id) ? path(id) : null, listCourses(null)]);
  const back = <BackLink href={`/learn/paths/${id}`} label="Back to the path" />;
  if (found?.state === "missing") return <div className="mx-auto max-w-[720px]">{back}<NotOnYet what="Paths" /></div>;
  if (found?.state === "error" || courses.state !== "ok") return <div className="mx-auto max-w-[720px]">{back}<LoadFailed what="this path" href={`/learn/paths/${id}/edit`} /></div>;
  const p = found?.row;
  if (!p || !p.mine) {
    return (
      <div className="mx-auto max-w-[720px]"><BackLink href="/learn/paths" label="Paths" />
        <EmptyState title="You can&rsquo;t change this path" body="Only the person who made it can." action={{ label: "See all paths", href: "/learn/paths" }} />
      </div>
    );
  }
  // A course already on the path stays in the list even when the course list doesn't include it.
  const options = new Map([...courses.rows, ...p.courses].map((c) => [c.id, c.title]));
  return (
    <div className="mx-auto max-w-[720px]">
      {back}
      <PageHeader title="Edit path" />
      <Card>
        <PathForm courses={[...options].map(([cid, title]) => ({ id: cid, title }))}
          path={{ id: p.id, title: p.title, about: p.about, shared: p.shared, courses: p.courses.map((c) => c.id) }} />
      </Card>
    </div>
  );
}
