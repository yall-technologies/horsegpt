"use client";
import { useActionState } from "react";
import { Button, buttonClass } from "@core/ui";
import { ConfirmButton } from "@core/ui/confirm-button";
import { Field, FormNote, Select, TextArea, TextInput } from "@/components/care/fields";
import { removeAlertAction } from "@/app/(app)/market/actions";
import { savedAlertChangeAction } from "../actions/saved-alert-change";
import { savedNoteAction } from "../actions/saved-note";

const OFTEN = [["now", "Right away"], ["daily", "Once a day"], ["weekly", "Once a week"], ["off", "Paused"]] as const;
const summary = "flex min-h-11 cursor-pointer items-center font-semibold";

// How often, pause, rename and stop watching for one saved search.
export function AlertControls({ id, label, often }: { id: string; label: string; often: string }) {
  const [r, run, pending] = useActionState(savedAlertChangeAction, null);
  const paused = often === "off";
  return (
    <div className="grid w-full gap-2 border-t border-line pt-3">
      <form action={run} key={often} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="id" value={id} />
        <Field label="Tell me" htmlFor={`often-${id}`} className="min-w-44 flex-1">
          <Select id={`often-${id}`} name="how_often" defaultValue={often}>{OFTEN.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
        </Field>
        <Button type="submit" name="do" value="often" disabled={pending}>Save</Button>
        <Button type="submit" name="do" value={paused ? "resume" : "pause"} disabled={pending}>{paused ? "Turn back on" : "Pause"}</Button>
      </form>
      <details>
        <summary className={summary}>Rename</summary>
        <form action={run} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="id" value={id} />
          <Field label="Name of this search" htmlFor={`name-${id}`} className="min-w-44 flex-1">
            <TextInput id={`name-${id}`} name="label" defaultValue={label} maxLength={120} required />
          </Field>
          <Button type="submit" name="do" value="rename" disabled={pending}>Save name</Button>
        </form>
      </details>
      <form action={removeAlertAction}>
        <input type="hidden" name="id" value={id} />
        <ConfirmButton label="Stop watching" confirmLabel="Yes, stop watching" aria={`Stop watching: ${label}`} className={buttonClass("ghost", "sm")} />
      </form>
      <FormNote result={r} />
    </div>
  );
}

export function SavedNote({ listing, note, title }: { listing: string; note: string; title: string }) {
  const [r, run, pending] = useActionState(savedNoteAction, null);
  return (
    <div className="grid gap-2">
      {note && <p className="long-text rounded-[12px] border border-line bg-side px-3 py-2 text-[15px]" data-no-translate>{note}</p>}
      <details>
        <summary className={summary}>{note ? "Change your note" : "Add a private note"}</summary>
        <form action={run} className="grid gap-2">
          <input type="hidden" name="listing" value={listing} />
          <Field label="Your note" hint="Only you can see this." htmlFor={`note-${listing}`}>
            <TextArea id={`note-${listing}`} name="note" defaultValue={note} maxLength={300} />
          </Field>
          <Button type="submit" disabled={pending} aria-label={`Save note: ${title}`}>Save note</Button>
        </form>
      </details>
      <FormNote result={r} />
    </div>
  );
}
