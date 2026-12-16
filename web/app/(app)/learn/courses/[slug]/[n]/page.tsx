import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LessonDone } from "@/components/learn/lesson-done";
import { ListenButton } from "@/components/learn/listen";
import { Crumb, LoadFailed } from "@/components/learn/parts";
import { MarkdownAnswer } from "@/components/chat/markdown-answer";
import { buttonClass } from "@/components/ui/button";
import { getCourse, markLessonOpened } from "@/lib/data/learn";

export async function generateMetadata({ params }: { params: Promise<{ slug: string; n: string }> }): Promise<Metadata> {
  const { slug, n } = await params;
  const { course } = await getCourse(slug);
  const l = course?.lessons.find((x) => x.position === Number(n));
  return { title: l ? `${l.title} · ${course!.title}` : "Lesson" };
}

export default async function LessonPage({ params }: { params: Promise<{ slug: string; n: string }> }) {
  const { slug, n } = await params;
  const { course, state } = await getCourse(slug, true);
  if (state === "error") return <><Crumb href="/learn/courses" label="Courses" /><LoadFailed what="This lesson" /></>;
  const lesson = course?.lessons.find((l) => l.position === Number(n));
  if (!course || !lesson) notFound();
  await markLessonOpened(lesson.id, course.id);
  const i = course.lessons.indexOf(lesson);
  const prev = course.lessons[i - 1];
  const next = course.lessons[i + 1];
  return (
    <article className="mx-auto max-w-[720px]">
      <Crumb href={`/learn/courses/${course.slug}`} label={course.title} />
      <p className="mt-2 text-[15px] font-semibold text-muted">Lesson {lesson.position} of {course.lessons.length} · {lesson.minutes} min</p>
      <h1 className="mb-3">{lesson.title}</h1>
      <ListenButton targetId="lesson-body" label="Listen to this lesson" className="mb-4" />
      {lesson.videoUrl && (
        <div className="mb-4 aspect-video overflow-hidden rounded-[16px] border border-line bg-ink">
          <iframe src={lesson.videoUrl} title={`Video for ${lesson.title}`} className="h-full w-full" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
        </div>
      )}
      <div id="lesson-body" className="text-[17px]"><MarkdownAnswer text={lesson.body} sources={[]} /></div>
      <div className="mt-8 grid gap-4 border-t border-line pt-5">
        <LessonDone slug={course.slug} lessonId={lesson.id} done={lesson.done} nextHref={next ? `/learn/courses/${course.slug}/${next.position}` : `/learn/courses/${course.slug}`} last={!next} />
        <nav aria-label="Lessons" className="flex flex-wrap justify-between gap-2">
          {prev ? <Link href={`/learn/courses/${course.slug}/${prev.position}`} className={buttonClass("ghost", "sm")}>← Lesson {prev.position}</Link> : <span />}
          {next && <Link href={`/learn/courses/${course.slug}/${next.position}`} className={buttonClass("ghost", "sm")}>Lesson {next.position} →</Link>}
        </nav>
      </div>
    </article>
  );
}
