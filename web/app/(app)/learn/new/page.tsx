import Link from "next/link";
import type { Metadata } from "next";
import { getPattern, myBarns, myCourses } from "@/lib/data/learn";
import { isUuid } from "@/lib/learn-core";
import { EmptyState, Icon, PageHeader } from "@/components/ui";
import { BackLink } from "@/components/learn/parts";
import { LearnIcon, type LearnIconName } from "@/components/learn/icons";
import { CourseForm } from "@/components/learn/course-form";
import { PatternForm } from "@/components/learn/pattern-form";
import { VideoForm } from "@/components/learn/video-form";

export const metadata: Metadata = { title: "Make something to learn" };

const KINDS: { key: "course" | "pattern" | "video"; title: string; body: string; icon: LearnIconName }[] = [
  { key: "course", title: "A course", body: "Lessons in your own words, with audio, video and a quiz.", icon: "book" },
  { key: "pattern", title: "A pattern or test", body: "The steps to learn, a link to the official version, and your own private copy.", icon: "steps" },
  { key: "video", title: "A video", body: "A YouTube or Vimeo link, or a video file.", icon: "play" },
];

export default async function NewLearnPage({ searchParams }: { searchParams: Promise<{ kind?: string; edit?: string }> }) {
  const sp = await searchParams;
  const kind = KINDS.find((k) => k.key === sp.kind)?.key ?? null;
  const barns = kind ? await myBarns() : [];
  const intro = (
    <p className="-mt-2 mb-5 text-[15.5px] text-muted">
      What you make starts private (only you, or your farm team if you pick it). When it&rsquo;s ready, ask for a check and a HorseGPT editor shares it with everyone.
    </p>
  );

  if (!kind) {
    return (
      <div className="mx-auto max-w-[680px]">
        <BackLink href="/learn" label="Learn" />
        <PageHeader title="Make something to learn" />
        {intro}
        <ul className="grid gap-3">
          {KINDS.map((k) => (
            <li key={k.key}>
              <Link href={`/learn/new?kind=${k.key}`} className="flex min-h-20 items-center gap-4 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[12px] border border-line bg-side text-teal"><LearnIcon name={k.icon} size={24} /></span>
                <span className="grid flex-1 gap-0.5"><span className="text-[17px] font-bold">{k.title}</span><span className="text-[15px] text-muted">{k.body}</span></span>
                <Icon name="chevronRight" className="text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (kind === "pattern" && sp.edit) {
    const r = isUuid(sp.edit) ? await getPattern(sp.edit) : { row: null, state: "ok" as const };
    const p = r.row;
    if (!p || !p.mine) {
      return <div className="mx-auto max-w-[680px]"><BackLink href="/learn/patterns" label="Patterns and tests" />
        <EmptyState title="You can't change this pattern" body="Only the member who added it can change it." action={{ label: "See patterns", href: "/learn/patterns" }} /></div>;
    }
    return (
      <div className="mx-auto max-w-[680px]">
        <BackLink href={`/learn/patterns/${p.id}`} label={p.title} />
        <PageHeader title="Change pattern" sub={p.status === "published" ? "Saving changes sends it back to an editor for a quick check." : undefined} />
        <PatternForm barns={barns} initial={{
          id: p.id, title: p.title, discipline: p.discipline, organization: p.organization ?? "", officialUrl: p.official_url ?? "",
          steps: p.steps, notes: p.notes, fileName: p.file_name, filePath: p.file_path, fileShared: p.file_shared, barnId: p.barn_id ?? "",
        }} />
      </div>
    );
  }

  const k = KINDS.find((x) => x.key === kind)!;
  const courses = kind === "video" ? await myCourses() : [];
  return (
    <div className="mx-auto max-w-[680px]">
      <BackLink href="/learn/new" label="Make something" />
      <PageHeader title={kind === "course" ? "New course" : kind === "pattern" ? "New pattern or test" : "New video"} sub={k.body} />
      {intro}
      {kind === "course" && <CourseForm barns={barns} />}
      {kind === "pattern" && <PatternForm barns={barns} />}
      {kind === "video" && <VideoForm barns={barns} courses={courses} />}
    </div>
  );
}
