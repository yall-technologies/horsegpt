"use client";
import { ActionForm } from "@/components/community/action-form";
import { Field, TextInput } from "@/components/care/fields";
import type { CareKind } from "@/lib/care-kinds";
import type { CareRecord } from "@/lib/data/care";
import { fixRecordAction } from "../actions/fix-record";
import type { BodySpot } from "../domain/lists";
import { NotesBox, OnlyMeBox, RecordBoxes } from "./record-boxes";

const TITLE_LETTERS = 120;

export function FixRecordForm({ record, kind, spots, canHide }: { record: CareRecord; kind: CareKind | null; spots: BodySpot[]; canHide: boolean }) {
  const id = `fix-${record.id}`;
  const hidden: Record<string, string> = { id: record.id, horse: record.animalId ?? "", kind: record.kind, version: String(record.version ?? ""), ...(canHide ? { can_hide: "1", was_hidden: record.onlyMe ? "1" : "" } : {}) };
  return (
    <ActionForm action={fixRecordAction} submit="Save the change" hidden={hidden}>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Date" htmlFor={`${id}-date`}><TextInput id={`${id}-date`} name="date" type="date" required defaultValue={record.date} /></Field>
        <Field label="Title" htmlFor={`${id}-title`}><TextInput id={`${id}-title`} name="title" maxLength={TITLE_LETTERS} defaultValue={record.title} autoComplete="off" /></Field>
        <RecordBoxes kind={kind} spots={spots} id={id} values={record.details} />
        <Field label="Next one due" htmlFor={`${id}-next`} hint="Clear it to take it off the calendar.">
          <TextInput id={`${id}-next`} name="next_due_on" type="date" defaultValue={record.nextDueOn ?? ""} aria-describedby={`${id}-next-hint`} />
        </Field>
        {record.expiresOn && <Field label="Good until" htmlFor={`${id}-until`}><TextInput id={`${id}-until`} name="expires_on" type="date" defaultValue={record.expiresOn} /></Field>}
      </div>
      <NotesBox id={id} value={record.details.findings} />
      {canHide && <OnlyMeBox on={record.onlyMe} />}
    </ActionForm>
  );
}
