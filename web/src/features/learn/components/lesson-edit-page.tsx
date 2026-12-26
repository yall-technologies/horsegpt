import { EmptyState, PageHeader } from "@core/ui";
import { BackLink, NotOnYet, SectionTitle } from "@/components/learn/parts";
import { LoadFailed } from "@/components/social/states";
import { fileLinks, getLesson } from "@/lib/data/learn";
import { courseHref, lessonHref, watchUrl } from "@/lib/learn-core";
import { HandoutForm, LessonEditForm } from "./lesson-edit-form";
import { QuickForm } from "./quick-form";
import { removeHandout } from "../actions/teach";
import { lessonHandouts } from "../data/together";

async function Handouts({ lessonId, href }: { lessonId: string; href: string }) {
  const list = await lessonHandouts(lessonId);
  if (list.state === "missing") return <NotOnYet what="Handouts" />;
  if (list.state === "error") return <LoadFailed what="the handouts" href={href} />;
  const links = await fileLinks(list.rows.map((h) => h.file_path));
  return (
    <section aria-labelledby="handouts" className="grid gap-3">
      <SectionTitle><span id="handouts">Handouts</span></SectionTitle>
      {list.rows.length === 0 ? <p className="text-muted">No handouts yet. Add a PDF or a picture below.</p> : (
        <ul className="grid gap-2">
          {list.rows.map((h) => (
            <li key={h.id} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
              {links[h.file_path]
                ? <a href={links[h.file_path]} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold long-text">{h.title}</a>
                : <p className="font-semibold long-text">{h.title}</p>}
              <QuickForm action={removeHandout} hidden={{ id: h.id }} label="Remove file" confirm="Tap again to remove" variant="ghost" size="sm" />
            </li>
          ))}
        </ul>
      )}
      <div className="rounded-[16px] border border-line bg-card p-4"><HandoutForm lessonId={lessonId} /></div>
    </section>
  );
}

export async function LessonEditPage({ params }: { params: Promise<{ slug: string; lesson: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug, lesson } = await params;
  const found = await getLesson(slug, lesson);
  const l = found.row;
  const here = `${lessonHref(slug, lesson)}/edit`;
  const wrap = (body: React.ReactNode) => (
    <div className="mx-auto grid max-w-[760px] gap-5">
      <div><BackLink href={l ? lessonHref(slug, lesson) : courseHref(slug)} label={l?.title ?? "Course"} /></div>{body}
    </div>
  );
  if (found.state === "missing") return wrap(<NotOnYet what="Courses" />);
  if (found.state === "error") return wrap(<LoadFailed what="this lesson" href={here} />);
  if (!l?.can_edit) return wrap(<EmptyState title="You can't change this lesson" body="Only the people who can change the course can." action={{ label: "See all courses", href: "/learn" }} />);
  const video = l.video_provider && l.video_key ? watchUrl({ provider: l.video_provider, key: l.video_key }) : "";
  return wrap(
    <>
      <PageHeader title="Change lesson" sub="If the course is shared with everyone, changing it sends it back to a HorseGPT editor for a check." />
      <LessonEditForm lesson={{ id: l.id, courseSlug: slug, title: l.title, body: l.body, minutes: l.minutes, video, hasAudio: Boolean(l.audio_path) }} />
      <Handouts lessonId={l.id} href={here} />
    </>,
  );
}
