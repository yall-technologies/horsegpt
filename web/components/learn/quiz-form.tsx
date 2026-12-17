"use client";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui";
import { submitQuiz, type FormState } from "@/app/(app)/learn/actions";
import type { QuizQuestion } from "@/lib/data/learn";

// One question per block, big tap-to-pick answers. Scoring happens on the server after you send.
export function QuizForm({ quizId, questions }: { quizId: string; questions: QuizQuestion[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(submitQuiz, {});
  const [picked, setPicked] = useState<Record<number, number>>({});
  const answered = Object.keys(picked).length;
  return (
    <form action={action} className="grid gap-5" aria-busy={pending}>
      <input type="hidden" name="quiz_id" value={quizId} />
      <input type="hidden" name="count" value={questions.length} />
      <ol className="grid gap-5">
        {questions.map((q, qi) => (
          <li key={q.id}>
            <fieldset className="grid gap-2 rounded-[16px] border border-line bg-card p-4 md:p-5">
              <legend className="float-left mb-2 w-full text-[17px] font-bold leading-snug long-text">
                <span className="mr-1 text-muted">{qi + 1}.</span>{q.prompt}
              </legend>
              {q.choices.map((c, ci) => (
                <label key={ci} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-[14px] border-[1.5px] border-line bg-card px-4 py-3 text-[16.5px] hover:bg-soft has-[:checked]:border-teal has-[:checked]:bg-teal-soft has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-teal">
                  <input type="radio" name={`q${qi + 1}`} value={ci} required={false} checked={picked[qi] === ci}
                    onChange={() => setPicked((p) => ({ ...p, [qi]: ci }))} className="h-5 w-5 shrink-0 accent-[var(--color-teal)]" />
                  <span className="long-text">{c}</span>
                </label>
              ))}
            </fieldset>
          </li>
        ))}
      </ol>
      {state.error && <p role="alert" className="error-box">{state.error}</p>}
      <div className="sticky bottom-3 z-10 grid gap-2 rounded-[16px] border border-line bg-card/95 p-3 shadow-[var(--shadow-composer)] backdrop-blur sm:flex sm:items-center">
        <p className="text-[15px] text-muted" aria-live="polite">{answered} of {questions.length} answered</p>
        <Button type="submit" variant="primary" disabled={pending || answered === 0} className="w-full sm:ml-auto sm:w-auto">
          {pending ? "Checking…" : "Check my answers"}
        </Button>
      </div>
    </form>
  );
}
