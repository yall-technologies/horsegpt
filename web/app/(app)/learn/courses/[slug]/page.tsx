import Link from "next/link";
import type { Metadata } from "next";
import { getMe } from "@core/supabase/server";
import { editorQuestions, getCourse, listLessons, paywall } from "@/lib/data/learn";
import { courseHref, lessonHref, levelLabel, nextLesson, topicLabel } from "@/lib/learn-core";
import { Badge, ButtonLink, Card, EmptyState, Icon, PageHeader, buttonClass } from "@core/ui";
import { ConfirmButton } from "@core/ui/confirm-button";
import { LoadFailed } from "@/components/social/states";
import { AdminBar, BackLink, NotOnYet, OwnerBar, ProgressBar, SectionTitle } from "@/components/learn/parts";
import { LearnIcon } from "@/components/learn/icons";
import { LessonForm } from "@/components/learn/lesson-form";
import { QuestionForm } from "@/components/learn/question-form";
import { GateCard, MembershipBar, PriceChip, PriceForm } from "@/components/learn/pay";
import { deleteQuestion } from "../../actions";
import { AssignedNotice, CourseExtras, CourseTools } from "@features/learn/server";

export const metadata: Metadata = { title: "Course" };

export default async function CoursePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ problem?: string; price?: string; price_problem?: string; left?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const back = <BackLink href="/learn" label="Learn" />;
  const [course, me] = await Promise.all([getCourse(slug), getMe()]);
  const c = course.row;
  if (course.state === "missing") return <div className="mx-auto max-w-[760px]">{back}<NotOnYet what="Courses" /></div>;
  if (course.state === "error") return <div className="mx-auto max-w-[760px]">{back}<LoadFailed what="this course" href={courseHref(slug)} /></div>;
  if (!c) {
    return (
      <div className="mx-auto max-w-[760px]">{back}
        <EmptyState title="This course isn't available" body="It may have been removed, or it's private to its author." action={{ label: "See all courses", href: "/learn" }} />
      </div>
    );
  }
  const [lessons, questions, pw] = await Promise.all([listLessons(c.id), c.can_edit ? editorQuestions(c.id) : Promise.resolve({ rows: [], state: "ok" as const }), paywall("course", c.id)]);
  const pay = pw.row;
  const gated = Boolean(pay && pay.access !== "free" && !pay.unlocked);
  const done = lessons.rows.filter((l) => l.done).length;
  const next = nextLesson(lessons.rows.filter((l) => !l.locked));
  const here = courseHref(c.slug);
  return (
    <div className="mx-auto grid max-w-[760px] gap-5">
      <div>{back}
        <PageHeader title={c.title} sub={<span className="inline-flex flex-wrap items-center gap-2">{topicLabel(c.topic)} · {levelLabel(c.level)} · by {c.author_name}<PriceChip access={pay?.access} cents={pay?.price_cents} /></span>} />
        {c.summary && <p className="-mt-2 text-[16.5px] long-text">{c.summary}</p>}
      </div>

      <AssignedNotice course={c} />
      {c.mine && <OwnerBar kind="course" id={c.id} status={c.status} back={here} barnName={c.barn_name} hidden={c.hidden} />}
      {c.can_edit && <PriceForm kind="course" id={c.id} pay={pay} back={here} saved={sp.price === "saved"} problem={sp.price_problem} />}
      {pay && gated && <GateCard kind="course" id={c.id} title={c.title} pay={pay} back={here} problem={sp.problem} />}
      {pay && <MembershipBar pay={pay} back={here} left={sp.left === "1"} />}
      {me?.isAdmin && <AdminBar kind="course" id={c.id} status={c.status} hidden={c.hidden} back={here} />}

      {lessons.state === "error" ? <LoadFailed what="the lessons" href={here} /> : lessons.rows.length > 0 && (
        <Card className="grid gap-3">
          <ProgressBar done={done} total={lessons.rows.length} label={`Progress in ${c.title}`} />
          {next && (
            <ButtonLink href={lessonHref(c.slug, next.slug)} variant="primary" className="w-full sm:w-auto sm:justify-self-start">
              {done === 0 ? "Start the course" : done === lessons.rows.length ? "Read it again" : `Continue: ${next.title}`}
            </ButtonLink>
          )}
        </Card>
      )}

      <section aria-labelledby="lessons">
        <SectionTitle icon="book"><span id="lessons">Lessons</span></SectionTitle>
        {lessons.rows.length === 0 ? (
          <EmptyState title="No lessons yet" body={c.can_edit ? "Add the first lesson below." : "The author hasn't added lessons yet."} />
        ) : (
          <ol className="grid overflow-hidden rounded-[16px] border border-line bg-card">
            {lessons.rows.map((l, i) => (
              <li key={l.id} className="border-b border-line last:border-b-0">
                <Link href={lessonHref(c.slug, l.slug)} className="flex min-h-16 items-center gap-3 px-4 py-3 text-ink no-underline hover:bg-side hover:text-ink">
                  <span aria-hidden="true" className={l.locked ? "grid h-8 w-8 shrink-0 place-items-center rounded-full border-[1.5px] border-line text-muted" : l.done
                    ? "grid h-8 w-8 shrink-0 place-items-center rounded-full bg-teal text-white"
                    : "grid h-8 w-8 shrink-0 place-items-center rounded-full border-[1.5px] border-line text-[14px] font-semibold text-muted"}>
                    {l.locked ? <Icon name="lock" size={16} /> : l.done ? <Icon name="check" size={18} /> : i + 1}
                  </span>
                  <span className="grid min-w-0 flex-1 gap-0.5">
                    <span className="font-semibold long-text">{l.title}</span>
                    <span className="text-[14px] text-muted">
                      {l.minutes} min{l.has_audio ? " · audio" : ""}{l.has_video ? " · video" : ""}{l.done ? " · done" : ""}{l.preview ? <> · <span className="font-semibold text-teal-dark">Free preview</span></> : null}{l.locked ? " · locked" : ""}
                    </span>
                  </span>
                  <Icon name="chevronRight" size={18} className="text-muted" />
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>

      {(c.quiz_id && c.quiz_questions > 0) && (
        <section aria-labelledby="quiz">
          <SectionTitle icon="quiz"><span id="quiz">Quiz</span></SectionTitle>
          <Card className="grid gap-3 sm:flex sm:items-center">
            <div className="grid gap-1">
              <p className="font-semibold">{c.quiz_questions} question{c.quiz_questions === 1 ? "" : "s"} about this course</p>
              {c.best_total ? <p className="text-[15px] text-muted">Your best: {c.best_score} of {c.best_total} right</p> : <p className="text-[15px] text-muted">Your score is saved so you can see how you improve.</p>}
            </div>
            <ButtonLink href={`/learn/quiz/${c.quiz_id}`} variant={done === lessons.rows.length && lessons.rows.length > 0 ? "primary" : "secondary"} className="w-full sm:ml-auto sm:w-auto">
              {c.best_total ? "Take the quiz again" : "Take the quiz"}
            </ButtonLink>
          </Card>
        </section>
      )}

      <CourseExtras course={c} lessonCount={lessons.rows.length} />

      {c.can_edit && (
        <section aria-labelledby="edit" className="grid gap-3">
          <SectionTitle><span id="edit">Add to this course</span></SectionTitle>
          <details className="rounded-[16px] border border-line bg-card" open={lessons.rows.length === 0}>
            <summary className="flex min-h-14 cursor-pointer items-center gap-2 px-4 font-semibold"><Icon name="plus" size={18} />Add a lesson</summary>
            <div className="border-t border-line p-4"><LessonForm courseId={c.id} courseSlug={c.slug} /></div>
          </details>
          <details className="rounded-[16px] border border-line bg-card">
            <summary className="flex min-h-14 cursor-pointer items-center gap-2 px-4 font-semibold"><LearnIcon name="quiz" size={18} />Quiz questions ({questions.rows.length})</summary>
            <div className="grid gap-4 border-t border-line p-4">
              {questions.rows.length > 0 && (
                <ol className="grid gap-2">
                  {questions.rows.map((q) => (
                    <li key={q.id} className="grid gap-1 rounded-[12px] border border-line p-3">
                      <p className="font-semibold long-text">{q.position}. {q.prompt}</p>
                      <p className="text-[15px] long-text">Right answer: <Badge tone="ok">{q.choices[q.answer]}</Badge></p>
                      <form action={deleteQuestion} className="justify-self-start">
                        <input type="hidden" name="question_id" value={q.id} /><input type="hidden" name="back" value={here} />
                        <ConfirmButton label="Remove question" confirmLabel="Tap again to remove" className={buttonClass("ghost", "sm", "text-error")} />
                      </form>
                    </li>
                  ))}
                </ol>
              )}
              <QuestionForm courseId={c.id} />
            </div>
          </details>
          <CourseTools course={c} lessons={lessons.rows} questions={questions.rows} />
        </section>
      )}
    </div>
  );
}
