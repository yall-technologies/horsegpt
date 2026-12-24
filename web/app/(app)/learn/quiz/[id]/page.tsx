import { cache } from "react";
import { pageTitle } from "@core/data/page-title";
import Link from "next/link";
import { getAttempt, getQuiz } from "@/lib/data/learn";
import { courseHref, isUuid, scoreWords } from "@/lib/learn-core";
import { ButtonLink, Card, EmptyState, Icon, PageHeader, cx } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { BackLink, NotOnYet } from "@/components/learn/parts";
import { QuizForm } from "@/components/learn/quiz-form";

const readQuiz = cache(getQuiz);
export const generateMetadata = pageTitle<{ id: string }>("Quiz", async ({ id }) => (isUuid(id) ? (await readQuiz(id)).row?.title : null));

export default async function QuizPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ attempt?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const quiz = isUuid(id) ? await readQuiz(id) : { row: null, state: "ok" as const };
  const q = quiz.row;
  const backHref = q?.course_slug ? courseHref(q.course_slug) : q?.kind === "glossary" ? "/learn/glossary" : "/learn";
  const back = <BackLink href={backHref} label={q?.course_title ?? (q?.kind === "glossary" ? "Horse words" : "Learn")} />;
  if (quiz.state === "missing") return <div className="mx-auto max-w-[720px]">{back}<NotOnYet what="Quizzes" /></div>;
  if (quiz.state === "error") return <div className="mx-auto max-w-[720px]">{back}<LoadFailed what="this quiz" href={`/learn/quiz/${id}`} /></div>;
  if (!q) {
    return <div className="mx-auto max-w-[720px]">{back}<EmptyState title="This quiz isn't available" body="It may have been removed." action={{ label: "Back to Learn", href: "/learn" }} /></div>;
  }
  const attempt = isUuid(sp.attempt) ? await getAttempt(sp.attempt) : null;
  const a = attempt?.row && attempt.row.quiz_id === q.id ? attempt.row : null;

  if (a) {
    const w = scoreWords(a.score, a.total);
    return (
      <div className="mx-auto grid max-w-[720px] gap-5">
        <div>{back}<PageHeader title={q.title} /></div>
        <Card className="grid gap-2 text-center" tone="cream">
          <p className="text-[15px] font-semibold text-muted">Your score</p>
          <p className="text-[40px] font-bold leading-none tabular-nums">{a.score} of {a.total}</p>
          <p className="text-[17px]">{w.note}</p>
          {q.best_total && q.best_score !== null && q.best_score > a.score && <p className="text-[15px] text-muted">Your best is {q.best_score} of {q.best_total}.</p>}
          <p className="text-[14.5px] text-muted">Saved to your learning record.</p>
        </Card>
        <section aria-labelledby="answers">
          <h2 id="answers" className="mb-3">Your answers</h2>
          <ol className="grid gap-3">
            {a.results.map((r) => {
              const right = r.chosen === r.correct;
              return (
                <li key={r.position}>
                  <Card className={cx("grid gap-2", right ? "border-[#B9D8BF]" : "border-[#E7B8B1]")}>
                    <p className="font-semibold long-text">{r.position}. {r.prompt}</p>
                    <p className={cx("flex items-start gap-2 text-[15.5px]", right ? "text-ok" : "text-error")}>
                      <Icon name={right ? "check" : "close"} size={18} className="mt-0.5" />
                      <span>{right ? "Right: " : r.chosen >= 0 ? "Your answer: " : "Skipped"}{r.chosen >= 0 && <span className="font-semibold">{r.choices[r.chosen]}</span>}</span>
                    </p>
                    {!right && <p className="text-[15.5px]">Right answer: <span className="font-semibold">{r.choices[r.correct]}</span></p>}
                    {r.explanation && <p className="text-[15px] text-muted long-text">{r.explanation}</p>}
                  </Card>
                </li>
              );
            })}
          </ol>
        </section>
        <div className="grid gap-3 sm:flex">
          <ButtonLink href={`/learn/quiz/${q.id}`} variant="primary" icon="retry" className="w-full sm:w-auto">Try again</ButtonLink>
          <ButtonLink href={backHref} className="w-full sm:w-auto">{q.course_slug ? "Back to the course" : "Back"}</ButtonLink>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-[720px] gap-4">
      <div>{back}
        <PageHeader title={q.title} sub={q.summary || `${q.questions.length} questions`} />
        {q.best_total ? <p className="-mt-2 text-[15px] text-muted">Your best so far: {q.best_score} of {q.best_total} right ({q.attempts} {q.attempts === 1 ? "try" : "tries"}).</p> : null}
        {q.course_slug && <p className="mt-1 text-[15px] text-muted">Not sure yet? <Link href={courseHref(q.course_slug)}>Read the lessons first</Link>.</p>}
      </div>
      {q.questions.length === 0
        ? <EmptyState title="No questions yet" body="The author hasn't added questions to this quiz." action={{ label: "Back", href: backHref }} />
        : <QuizForm quizId={q.id} questions={q.questions} />}
    </div>
  );
}
