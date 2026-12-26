import { Card, EmptyState, PageHeader } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { BackLink, NotOnYet } from "@/components/learn/parts";
import { listCourses } from "@/lib/data/learn";
import { isUuid, watchUrl } from "@/lib/learn-core";
import { liveLesson } from "../data/together";
import { learnSwitches } from "../data/switches";
import { LiveForm } from "./live-form";

const off = (
  <div className="mx-auto max-w-[720px]"><BackLink href="/learn" label="Learn" /><NotOnYet what="Live lessons" /></div>
);

export async function LiveNewPage() {
  const [sw, courses] = await Promise.all([learnSwitches(), listCourses(null)]);
  if (!sw.live) return off;
  return (
    <div className="mx-auto max-w-[720px]">
      <BackLink href="/learn/live" label="Live lessons" />
      <PageHeader title="Put up a live lesson" sub="HorseGPT doesn&rsquo;t host the call. You paste a link from the meeting app you use." />
      <Card><LiveForm courses={courses.rows.filter((c) => c.mine).map((c) => ({ id: c.id, title: c.title }))} /></Card>
    </div>
  );
}

export async function LiveEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sw = await learnSwitches();
  if (!sw.live) return off;
  const [found, courses] = await Promise.all([isUuid(id) ? liveLesson(id) : null, listCourses(null)]);
  const back = <BackLink href={`/learn/live/${id}`} label="Back to the lesson" />;
  if (found?.state === "missing") return off;
  // A failed course list would drop the course from the lesson on save, so it counts as a failed load.
  if (found?.state === "error" || courses.state === "error") return <div className="mx-auto max-w-[720px]">{back}<LoadFailed what="this live lesson" href={`/learn/live/${id}/edit`} /></div>;
  const l = found?.row;
  if (!l || !l.mine || l.cancelled) {
    return (
      <div className="mx-auto max-w-[720px]"><BackLink href="/learn/live" label="Live lessons" />
        <EmptyState title="You can&rsquo;t change this lesson" body="Only its teacher can, and only if it wasn&rsquo;t cancelled." action={{ label: "See live lessons", href: "/learn/live" }} />
      </div>
    );
  }
  const options = courses.rows.filter((c) => c.mine || c.slug === l.course_slug);
  return (
    <div className="mx-auto max-w-[720px]">
      {back}
      <PageHeader title="Edit live lesson" sub="If you change the time, everyone with a seat gets a notice." />
      <Card>
        <LiveForm courses={options.map((c) => ({ id: c.id, title: c.title }))} live={{
          id: l.id, title: l.title, about: l.about, startsAt: l.starts_at, minutes: l.minutes, joinUrl: l.join_url ?? "", seats: l.seats,
          courseId: options.find((c) => c.slug === l.course_slug)?.id ?? "",
          replayUrl: l.replay_provider && l.replay_key ? watchUrl({ provider: l.replay_provider, key: l.replay_key }) : "",
        }} />
      </Card>
    </div>
  );
}
