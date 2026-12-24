"use client";
import { useId } from "react";
import { STATE_WORDS, type StatusState } from "@features/trust-safety";
import { postStatusAction } from "../services/post-status-action";
import { ReasonForm } from "./reason-form";

const STATES = Object.keys(STATE_WORDS) as StatusState[];

/** A new problem (no notice), or an update to one. Each button is a state, and posts right away. */
export function StatusPostForm({ notice, parts }: { notice: string | null; parts: string[] }) {
  const id = useId();
  return (
    <ReasonForm action={postStatusAction} hidden={notice ? { notice } : {}} idPrefix={id} reasonLabel="What everyone will read" reasonHint="Plain words. Never a person's name. Also saved in the audit log."
      buttons={STATES.filter((s) => notice || s !== "fixed").map((s) => ({ value: s, label: `Post: ${STATE_WORDS[s]}`, variant: s === STATES[0] ? "primary" as const : "secondary" as const }))}>
      {!notice && (
        <>
          <div className="field"><label htmlFor={`${id}-title`}>What is wrong</label><input id={`${id}-title`} name="title" className="input" required minLength={5} maxLength={120} /></div>
          <fieldset className="grid gap-1"><legend className="font-semibold">Parts of the app</legend>
            <div className="flex flex-wrap gap-x-5">
              {parts.map((p) => <label key={p} className="inline-flex min-h-11 items-center gap-2"><input type="checkbox" name="parts" value={p} className="size-5" />{p}</label>)}
            </div>
          </fieldset>
        </>
      )}
    </ReasonForm>
  );
}
