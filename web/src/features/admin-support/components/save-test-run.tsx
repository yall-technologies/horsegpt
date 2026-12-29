"use client";
import { useId, type ReactNode } from "react";
import { ReasonForm } from "./reason-form";
import { saveTestRunAction } from "../services/save-test-run-action";

const COUNTS = [["right", "Got right"], ["handed_on", "Handed on"], ["unproven", "Unproven"], ["wrong", "Wrong"]] as const;

/** The totals of one finished test, for the before and after. No question, answer or name goes in here. */
export function SaveTestRun() {
  const id = useId();
  const field = (name: string, label: string, box: ReactNode, hint?: string) => (
    <div className="field min-w-0"><label htmlFor={`${id}-${name}`}>{label}</label>{box}{hint && <span id={`${id}-${name}-hint`} className="hint">{hint}</span>}</div>
  );
  return (
    <ReasonForm action={saveTestRunAction} hidden={{}} idPrefix={id} rows={1} buttons={[{ value: "save", label: "Save the test run", variant: "primary" }]}>
      <p className="text-muted">Copy the totals from the test itself. Don&apos;t type questions, words from papers or names here.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {field("kind", "What was tested", <select id={`${id}-kind`} name="kind" className="input" required defaultValue=""><option value="" disabled>Pick one</option><option value="chat">Chat</option><option value="paper">Paper reader</option></select>)}
        {field("real_ai", "Who answered", <select id={`${id}-real_ai`} name="real_ai" className="input" required defaultValue=""><option value="" disabled>Pick one</option><option value="true">Real AI</option><option value="false">Pretend AI</option></select>)}
        {field("model", "AI model", <input id={`${id}-model`} name="model" className="input" required maxLength={120} autoComplete="off" />)}
        {field("test_set", "Test questions", <input id={`${id}-test_set`} name="test_set" className="input" required minLength={2} maxLength={80} autoComplete="off" aria-describedby={`${id}-test_set-hint`} />, "A name for the set, the same each time it is used, so runs can be compared.")}
        {field("code_version", "Code version", <input id={`${id}-code_version`} name="code_version" className="input" required pattern="[0-9a-fA-F]{7,40}" autoComplete="off" autoCapitalize="none" aria-describedby={`${id}-code_version-hint`} />, "The commit the test ran on, 7 to 40 letters and numbers.")}
        {field("ran_at", "When it ran (UTC)", <input id={`${id}-ran_at`} name="ran_at" className="input" type="datetime-local" required />)}
        {COUNTS.map(([name, label]) => <div key={name}>{field(name, label, <input id={`${id}-${name}`} name={name} className="input" type="number" inputMode="numeric" min={0} max={100000} step={1} required />)}</div>)}
      </div>
    </ReasonForm>
  );
}
