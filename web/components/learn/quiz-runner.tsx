"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { submitQuizAction } from "@/app/(app)/learn/actions";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/icons";
import type { Marked, Question } from "@/lib/data/learn";
import { scoreWords } from "@/lib/learn/course";

// One question at a time with big answer buttons, then the score with every answer explained. Try again any time.
export function QuizRunner({ quizId, questions }: { quizId: string; questions: Question[] }) {
  const router = useRouter();
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>(() => questions.map(() => null));
  const [result, setResult] = useState<Marked | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    heading.current?.focus();
  }, [i, result]);

  const q = questions[i];
  const picked = answers[i];
  const allAnswered = answers.every((a) => a !== null);

  function pick(n: number) {
    setAnswers((a) => a.map((v, k) => (k === i ? n : v)));
  }
  function submit() {
    setError("");
    start(async () => {
      const r = await submitQuizAction(quizId, answers as number[]).catch(() => ({ ok: false as const, error: "No signal. Your answers are still here: try again." }));
      if (!r.ok) { setError(r.error); return; }
      setResult(r.result);
      router.refresh();
    });
  }
  function retake() {
    setAnswers(questions.map(() => null));
    setResult(null);
    setI(0);
  }

  if (result) {
    return (
      <section aria-labelledby="score">
        <div className="mb-5 grid justify-items-center gap-1 rounded-[20px] border border-line bg-side px-6 py-6 text-center">
          <h2 id="score" ref={heading} tabIndex={-1} className="text-[28px] outline-none">{result.score} of {result.total}</h2>
          <p className="text-[17px]">{scoreWords(result.score, result.total)}</p>
          <Button variant="primary" icon="retry" onClick={retake} className="mt-2">Try again</Button>
        </div>
        <h3 className="mb-2 text-[18px]">Your answers</h3>
        <ol className="grid gap-3">
          {questions.map((qq, k) => {
            const m = result.items[k];
            const right = m && m.picked === m.answer;
            return (
              <li key={qq.id} className={cx("rounded-[16px] border p-4", right ? "border-[#B9D8BF] bg-ok-soft" : "border-[#E7B8B1] bg-error-soft")}>
                <p className="flex items-start gap-2 font-semibold"><Icon name={right ? "check" : "close"} className={cx("mt-0.5", right ? "text-ok" : "text-error")} />
                  <span>{k + 1}. {qq.prompt}</span></p>
                <p className="mt-1">{right ? "Right" : "Not quite"}: {right ? qq.choices[m.answer] : <>you picked “{qq.choices[m?.picked ?? 0]}”. The answer is <strong>{qq.choices[m?.answer ?? 0]}</strong>.</>}</p>
                {m?.explanation && <p className="mt-1 text-[15px]">{m.explanation}</p>}
              </li>
            );
          })}
        </ol>
      </section>
    );
  }

  return (
    <section aria-labelledby="qhead">
      <div className="mb-3 flex items-center gap-3">
        <p className="font-semibold text-muted">Question {i + 1} of {questions.length}</p>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-soft" aria-hidden="true">
          <div className="h-full rounded-full bg-teal transition-[width]" style={{ width: `${(answers.filter((a) => a !== null).length / questions.length) * 100}%` }} />
        </div>
      </div>
      <fieldset className="rounded-[16px] border border-line bg-card p-4 md:p-6">
        <legend className="sr-only">Question {i + 1}</legend>
        <h2 id="qhead" ref={heading} tabIndex={-1} className="mb-4 text-[20px] leading-snug outline-none">{q.prompt}</h2>
        <div className="grid gap-2.5">
          {q.choices.map((c, n) => (
            <button key={n} type="button" onClick={() => pick(n)} aria-pressed={picked === n}
              className={cx("flex min-h-14 items-center gap-3 rounded-[14px] border-[1.5px] px-4 py-3 text-left text-[16.5px] font-semibold transition-colors",
                picked === n ? "border-teal bg-teal-soft text-teal-dark" : "border-line bg-card text-ink hover:bg-soft")}>
              <span aria-hidden="true" className={cx("grid h-7 w-7 shrink-0 place-items-center rounded-full border-[1.5px] text-[14px]", picked === n ? "border-teal bg-teal text-white" : "border-line")}>
                {picked === n ? <Icon name="check" size={16} /> : String.fromCharCode(65 + n)}
              </span>
              {c}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" onClick={() => setI(i - 1)} disabled={i === 0}>← Back</Button>
        {i < questions.length - 1 ? (
          <Button variant="primary" onClick={() => setI(i + 1)} disabled={picked === null}>Next question</Button>
        ) : (
          <Button variant="primary" onClick={submit} disabled={!allAnswered || pending} aria-busy={pending}>{pending ? "Marking…" : "See my score"}</Button>
        )}
      </div>
      {i === questions.length - 1 && !allAnswered && <p className="mt-2 text-[15px] text-muted">Answer every question to see your score. Go back to any you skipped.</p>}
      <p role="alert" className={error ? "mt-3 text-error" : "sr-only"}>{error}</p>
    </section>
  );
}
