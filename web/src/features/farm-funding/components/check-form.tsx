"use client";
import { SaveForm } from "@features/money";
import { checkSaveAction } from "../actions/check-save-action";
import type { Answers, Question } from "../domain/program";

const SAID = { yes: "Yes", no: "No" } as const;
/** A program's yes or no questions, with what the member said last time. */
export function CheckForm({ programId, questions, answers }: { programId: string; questions: Question[]; answers: Answers }) {
  return (
    <SaveForm action={checkSaveAction} name="Could it fit you?" label="Save my answers">
      <input type="hidden" name="id" value={programId} />
      {questions.map((q) => (
        <fieldset key={q.key} className="min-w-0 border-t border-line pt-3">
          <legend className="long-text float-left mb-1 w-full font-semibold">{q.ask}</legend>
          <div className="clear-both flex gap-6">
            {(["yes", "no"] as const).map((v) => <label key={v} className="flex min-h-12 min-w-16 items-center gap-2"><input type="radio" name={`ask:${q.key}`} value={v} defaultChecked={answers[q.key] === v} className="h-6 w-6" /><span>{SAID[v]}</span></label>)}
          </div>
        </fieldset>
      ))}
    </SaveForm>
  );
}
