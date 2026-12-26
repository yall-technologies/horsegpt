"use client";
import { ActionForm } from "@/components/community/action-form";
import { Field, TextInput } from "@/components/care/fields";
import type { CareRecord } from "@/lib/data/care";
import { removeRecordAction } from "../actions/remove-record";

const REASON_LETTERS = 300;

export function TakeOffForm({ record }: { record: CareRecord }) {
  const id = `off-${record.id}`;
  return (
    <ActionForm action={removeRecordAction} submit="Take it off" variant="danger" hidden={{ id: record.id, horse: record.animalId ?? "" }}>
      <p>It leaves the horse&apos;s record, and its next date leaves the calendar. Nothing is lost: you can put it back.</p>
      <Field label="Why (optional)" htmlFor={id} hint="For example: wrong horse, or entered twice.">
        <TextInput id={id} name="reason" maxLength={REASON_LETTERS} autoComplete="off" aria-describedby={`${id}-hint`} />
      </Field>
    </ActionForm>
  );
}
