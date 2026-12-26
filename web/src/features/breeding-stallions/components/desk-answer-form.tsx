"use client";
import { useBreedingAction } from "@/components/breeding/action-form";
import { Field, FormNote, TextArea } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { ConfirmButton } from "@core/ui/confirm-button";
import { answerBooking } from "../actions/answer-booking";
import { TEXT } from "../config/limits";

/** One request, three answers: each button sends its own `answer`. */
export function DeskAnswerForm({ booking, minor, waitlisted = false }: { booking: string; minor: boolean; waitlisted?: boolean }) {
  const { form, state: [result, run, pending] } = useBreedingAction(answerBooking, false);
  return (
    <form ref={form} action={run} className="grid gap-3">
      <input type="hidden" name="booking" value={booking} />
      {minor ? <p className="text-[15px]">They are under 18, so no note can be sent. Write to their parent.</p> : (
        <Field label="Note to them (if you like)" htmlFor={`note-${booking}`}><TextArea id={`note-${booking}`} name="note" maxLength={TEXT.note} /></Field>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="answer" value="accepted" variant="primary" icon="check" disabled={pending}>Accept</Button>
        {!waitlisted && <Button type="submit" name="answer" value="waitlisted" disabled={pending}>Waiting list</Button>}
        <ConfirmButton name="answer" value="declined" label="Turn down" confirmLabel="Tap again to turn down" className="btn btn-danger min-h-12" />
      </div>
      <FormNote result={result} />
    </form>
  );
}
