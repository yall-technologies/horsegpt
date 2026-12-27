"use client";
import { useActionState } from "react";
import { Field, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { answerOffer } from "../actions/answer-offer";
import { FIELD } from "../config/limits";

/** Yes or no to a job offer, with a few words if they want. */
export function OfferAnswer({ id }: { id: string }) {
  const [result, run, pending] = useActionState(answerOffer, null);
  return (
    <form action={run} className="grid gap-3">
      <input type="hidden" name="id" value={id} />
      <Field label="Anything to say with your answer?" htmlFor={`say-${id}`} hint="You can leave this empty."><TextInput id={`say-${id}`} name="note" maxLength={FIELD.answer} aria-describedby={`say-${id}-hint`} /></Field>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" name="answer" value="yes" variant="primary" disabled={pending}>Say yes</Button>
        <Button type="submit" name="answer" value="no" variant="secondary" disabled={pending}>Say no</Button>
      </div>
      {result && <p role={result.ok ? "status" : "alert"} className="font-semibold">{result.message}</p>}
    </form>
  );
}
