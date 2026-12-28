"use client";
import { useId, useState, useTransition } from "react";
import { DeskForm } from "@core/desk/desk-form";
import { askedOrLost } from "@core/desk/lost";
import { TickField } from "@core/desk/fields";
import { Button } from "@core/ui/button";
import { answerQuestion } from "../actions/answer-question";
import { draftAnswer } from "../actions/draft-answer";

const ANSWER_MAX = 2000;

/** One answer box. The draft only fills the box: nothing goes out until the owner sends it. */
export function AnswerForm({ page, question, answer, shown, drafts }: { page: string; question: string; answer: string | null; shown: boolean; drafts: boolean }) {
  const [words, setWords] = useState(answer ?? ""), [note, setNote] = useState(""), [busy, start] = useTransition(), box = useId();
  const draft = () => start(async () => {
    const r = await askedOrLost(draftAnswer(page, question));
    setNote(r.ok ? "Read it over and fix anything before you send it." : r.error);
    if (r.ok) setWords(r.draft);
  });
  return (
    <div className="grid gap-3">
      <DeskForm action={answerQuestion} submit={answer ? "Send the new answer" : "Send answer"} hidden={{ question }} keep>
        <div className="field grid gap-1"><label htmlFor={box}>Your answer</label><textarea id={box} name="answer" rows={3} maxLength={ANSWER_MAX} required value={words} onChange={(e) => setWords(e.target.value)} className="input" /></div>
        <TickField name="public" label="Show this on my page for everybody" hint="Their name is never shown." on={shown} />
      </DeskForm>
      {drafts && <div className="grid gap-2"><Button size="sm" icon="sparkles" onClick={draft} disabled={busy} className="justify-self-start">{busy ? "Writing…" : "Write me a draft"}</Button><p role="status" className="text-muted empty:hidden">{note}</p></div>}
      {!answer && <DeskForm action={answerQuestion} submit="Close without an answer" variant="ghost" small hidden={{ question, close: "1" }} />}
    </div>
  );
}
