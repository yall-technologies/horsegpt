"use client";
import { ActionForm } from "@/components/community/action-form";
import { Field, Select } from "@/components/care/fields";
import { daysWords } from "@/lib/number-list";
import { Button } from "@core/ui/button";
import { answerAskAction } from "../actions/answer-ask";

/** Yes for a while, or no. */
export function AnswerForm({ id, animalId, choices, asker }: { id: string; animalId: string; choices: number[]; asker: string }) {
  return (
    <ActionForm action={answerAskAction} submit="Yes, let them see" hidden={{ id, horse: animalId }} extraButtons={<Button type="submit" name="answer" value="no" variant="secondary">No</Button>}>
      <Field label={`How long can ${asker} see them?`} htmlFor={`${id}-days`}><Select id={`${id}-days`} name="days">{choices.map((d) => <option key={d} value={d}>{daysWords(d)}</option>)}</Select></Field>
    </ActionForm>
  );
}
