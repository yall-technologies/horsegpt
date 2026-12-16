import type { Metadata } from "next";
import Link from "next/link";
import { LearnTabs, LoadFailed, NotOnYet } from "@/components/learn/parts";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { listQuizzes } from "@/lib/data/learn";
import { bestAttempt } from "@/lib/learn/course";

export const metadata: Metadata = { title: "Quizzes" };

export default async function QuizzesPage() {
  const res = await listQuizzes();
  return (
    <>
      <PageHeader title="Learn" sub="Short quizzes to test what you know. Every answer comes with an explanation, and you can try again any time." />
      <LearnTabs current="quizzes" />
      {res.state === "missing" ? <NotOnYet what="Quizzes" /> : res.state === "error" ? <LoadFailed what="Quizzes" /> : res.rows.length === 0 ? (
        <EmptyState icon="check" title="No quizzes yet" body="New quizzes are on the way." />
      ) : (
        <ul className="grid gap-3.5 md:grid-cols-2">
          {res.rows.map((q) => {
            const best = bestAttempt(q.attempts);
            return (
              <li key={q.id} className="grid content-between gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
                <div className="grid gap-2">
                  <h2 className="text-[18px]"><Link href={`/learn/quizzes/${q.slug}`} className="text-ink no-underline hover:underline">{q.title}</Link></h2>
                  <p className="text-muted">{q.summary}</p>
                  <p className="flex flex-wrap gap-1.5">
                    <Badge>{q.count} questions</Badge>
                    {best ? <Badge tone={best.score === best.total ? "ok" : "teal"}>Best: {best.score} of {best.total}</Badge> : <Badge>Not tried yet</Badge>}
                    {q.attempts.length > 0 && <Badge>{q.attempts.length} {q.attempts.length === 1 ? "try" : "tries"}</Badge>}
                  </p>
                </div>
                <Link href={`/learn/quizzes/${q.slug}`} className={buttonClass(best ? "secondary" : "primary", "sm", "justify-self-start")}>{best ? "Try again" : "Start the quiz"}</Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
