"use client";
import { useActionState, useEffect, useId, useRef } from "react";
import { Button } from "@/components/ui";
import { addQuestion, type FormState } from "@/app/(app)/learn/actions";
import { LIMITS } from "@/lib/learn-core";

// Course authors add a quiz question: the question, up to 5 answers, which one is right, and why.
export function QuestionForm({ courseId }: { courseId: string }) {
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<FormState, FormData>(addQuestion, {});
  useEffect(() => { if (state.ok) form.current?.reset(); }, [state]);
  return (
    <form ref={form} action={action} className="grid gap-4" aria-busy={pending}>
      <input type="hidden" name="course_id" value={courseId} />
      <div className="field">
        <label htmlFor={`${id}-p`}>Question</label>
        <input id={`${id}-p`} name="prompt" className="input" maxLength={LIMITS.prompt} required />
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-[15px] font-semibold">Answers (pick the right one)</legend>
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="flex items-center gap-3">
            <input type="radio" name="answer" value={n - 1} id={`${id}-r${n}`} defaultChecked={n === 1} className="h-6 w-6 shrink-0 accent-[var(--color-teal)]"
              aria-label={`Answer ${n} is the right one`} />
            <label htmlFor={`${id}-c${n}`} className="sr-only">Answer {n}</label>
            <input id={`${id}-c${n}`} name={`choice${n}`} className="input" maxLength={LIMITS.choice} required={n <= 2}
              placeholder={n <= 2 ? `Answer ${n}` : `Answer ${n} (optional)`} />
          </div>
        ))}
      </fieldset>
      <div className="field">
        <label htmlFor={`${id}-e`}>Why it&rsquo;s right (optional)</label>
        <input id={`${id}-e`} name="explanation" className="input" maxLength={LIMITS.explanation} />
      </div>
      {state.error && <p role="alert" className="error-box">{state.error}</p>}
      {state.ok && <p role="status" className="notice">{state.ok}</p>}
      <Button type="submit" variant="primary" icon="plus" disabled={pending} className="justify-self-start">{pending ? "Adding…" : "Add question"}</Button>
    </form>
  );
}
