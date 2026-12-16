import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Crumb, LoadFailed } from "@/components/learn/parts";
import { QuizRunner } from "@/components/learn/quiz-runner";
import { getQuiz } from "@/lib/data/learn";
import { bestAttempt } from "@/lib/learn/course";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { quiz } = await getQuiz((await params).slug);
  return { title: quiz?.title ?? "Quiz" };
}

export default async function QuizPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { quiz, questions, state } = await getQuiz(slug);
  if (state === "error") return <><Crumb href="/learn/quizzes" label="Quizzes" /><LoadFailed what="This quiz" /></>;
  if (!quiz || !questions.length) notFound();
  const best = bestAttempt(quiz.attempts);
  return (
    <div className="mx-auto max-w-[720px]">
      <Crumb href="/learn/quizzes" label="Quizzes" />
      <h1 className="mt-2">{quiz.title}</h1>
      <p className="mb-5 mt-1 text-muted">{quiz.summary}{best ? ` Your best so far: ${best.score} of ${best.total}.` : ""}</p>
      <QuizRunner quizId={quiz.id} questions={questions} />
    </div>
  );
}
