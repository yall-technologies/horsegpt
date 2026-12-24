import { cache } from "react";
import { pageTitle } from "@core/data/page-title";
import Link from "next/link";
import { fileLinks, getCourse, getLesson, paywall } from "@/lib/data/learn";
import { courseHref, lessonHref, plainText } from "@/lib/learn-core";
import { Badge, EmptyState, Icon, buttonClass } from "@core/ui";
import { ConfirmButton } from "@core/ui/confirm-button";
import { LoadFailed } from "@/components/social/states";
import { BackLink, NotOnYet } from "@/components/learn/parts";
import { ListenButton } from "@/components/learn/listen-button";
import { BigPlayer } from "@/components/learn/big-player";
import { VideoEmbed } from "@/components/learn/video-embed";
import { LessonBody } from "@/components/learn/lesson-body";
import { MarkOpened } from "@/components/learn/mark-opened";
import { GateCard } from "@/components/learn/pay";
import { deleteLesson, setLessonDone } from "../../../actions";

const readLesson = cache(getLesson);
export const generateMetadata = pageTitle<{ slug: string; lesson: string }>("Lesson", async ({ slug, lesson }) => (await readLesson(slug, lesson)).row?.title);

export default async function LessonPage({ params, searchParams }: { params: Promise<{ slug: string; lesson: string }>; searchParams: Promise<{ problem?: string }> }) {
  const { slug, lesson } = await params;
  const sp = await searchParams;
  const r = await readLesson(slug, lesson);
  const l = r.row;
  const back = <BackLink href={courseHref(slug)} label={l?.course_title ?? "Course"} />;
  if (r.state === "missing") return <div className="mx-auto max-w-[720px]">{back}<NotOnYet what="Lessons" /></div>;
  if (r.state === "error") return <div className="mx-auto max-w-[720px]">{back}<LoadFailed what="this lesson" href={lessonHref(slug, lesson)} /></div>;
  if (!l) {
    // A locked lesson comes back empty: show the gate when the course itself is there.
    const c = (await getCourse(slug)).row;
    const pay = c ? (await paywall("course", c.id)).row : null;
    if (c && pay && pay.access !== "free" && !pay.unlocked) {
      return (
        <div className="mx-auto grid max-w-[720px] gap-4">
          <BackLink href={courseHref(slug)} label={c.title} />
          <GateCard kind="course" id={c.id} title={c.title} pay={pay} back={lessonHref(slug, lesson)} problem={sp.problem} />
        </div>
      );
    }
    return (
      <div className="mx-auto max-w-[720px]">{back}
        <EmptyState title="This lesson isn't available" body="It may have moved or been removed." action={{ label: "Back to the course", href: courseHref(slug) }} />
      </div>
    );
  }
  const here = lessonHref(l.course_slug, l.slug);
  const nextHref = l.next_slug ? lessonHref(l.course_slug, l.next_slug) : l.quiz_id ? `/learn/quiz/${l.quiz_id}` : courseHref(l.course_slug);
  const audio = l.audio_path ? (await fileLinks([l.audio_path]))[l.audio_path] : null;
  return (
    <article className="mx-auto grid max-w-[720px] gap-5">
      <MarkOpened lessonId={l.id} />
      <div>
        {back}
        <p className="text-[14.5px] font-semibold text-muted">Lesson {l.lesson_number} of {l.lesson_count} · {l.minutes} min</p>
        <h1 className="mt-1 long-text">{l.title}</h1>
        {l.done && <Badge tone="ok" className="mt-2"><Icon name="check" size={14} />Done</Badge>}
      </div>

      {audio ? (
        <BigPlayer src={audio} title={`Audio: ${l.title}`} />
      ) : l.audio_path ? (
        <p className="notice">The audio for this lesson can&rsquo;t be played right now. You can still have the text read aloud.</p>
      ) : null}
      <ListenButton text={`${l.title}. ${plainText(l.body)}`} label={audio ? "Read the text aloud" : "Listen"} what="this lesson" />

      {l.video_provider && l.video_key && <VideoEmbed provider={l.video_provider} videoKey={l.video_key} title={`Video for ${l.title}`} />}

      <LessonBody text={l.body} />

      <div className="grid gap-3 rounded-[16px] border border-line bg-side p-4 sm:flex sm:items-center">
        {l.done ? (
          <>
            <p className="flex items-center gap-2 font-semibold"><Icon name="check" className="text-ok" />You finished this lesson.</p>
            <form action={setLessonDone} className="sm:ml-auto">
              <input type="hidden" name="lesson_id" value={l.id} /><input type="hidden" name="done" value="0" /><input type="hidden" name="back" value={here} />
              <button type="submit" className={buttonClass("ghost", "sm")}>Mark as not done</button>
            </form>
          </>
        ) : (
          <form action={setLessonDone} className="w-full">
            <input type="hidden" name="lesson_id" value={l.id} /><input type="hidden" name="done" value="1" /><input type="hidden" name="back" value={here} />
            <button type="submit" className={buttonClass("primary", "md", "w-full sm:w-auto")}><Icon name="check" />Mark as done</button>
          </form>
        )}
      </div>

      <nav aria-label="Lessons in this course" className="grid gap-3 sm:grid-cols-2">
        {l.prev_slug ? (
          <Link href={lessonHref(l.course_slug, l.prev_slug)} className="grid gap-0.5 rounded-[14px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
            <span className="text-[14px] text-muted">Previous lesson</span><span className="font-semibold long-text">{l.prev_title}</span>
          </Link>
        ) : <span className="hidden sm:block" />}
        <Link href={nextHref} className="grid gap-0.5 rounded-[14px] border-[1.5px] border-teal bg-card p-4 text-ink no-underline hover:bg-teal-soft hover:text-ink sm:text-right">
          <span className="text-[14px] text-muted">{l.next_slug ? "Next lesson" : l.quiz_id ? "Finished the lessons?" : "All done"}</span>
          <span className="font-semibold long-text">{l.next_slug ? l.next_title : l.quiz_id ? "Take the quiz" : "Back to the course"}</span>
        </Link>
      </nav>

      {l.can_edit && (
        <form action={deleteLesson} className="justify-self-start">
          <input type="hidden" name="lesson_id" value={l.id} /><input type="hidden" name="back" value={courseHref(l.course_slug)} />
          <ConfirmButton label="Delete this lesson" confirmLabel="Tap again to delete this lesson" className={buttonClass("danger", "sm")} />
        </form>
      )}
    </article>
  );
}
