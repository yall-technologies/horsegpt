import { getTz } from "@core/config/tz";
import { Part, Rows } from "@core/desk/bits";
import { dayOf } from "@core/desk/days";
import { DeskForm } from "@core/desk/desk-form";
import { LongField, PickField } from "@core/desk/fields";
import { Listing } from "@core/desk/listing";
import { addNote } from "../actions/add-note";
import { personNotes } from "../data/notes";
import type { Kept } from "../data/person";
import { NOTE_MAX } from "../domain/limits";
import { NOTE_KINDS, noteKindName, noteWords } from "../domain/stages";
import { FollowUpFields } from "./follow-up-fields";

export async function NotesPart({ kept }: { kept: Kept }) {
  const [notes, tz] = await Promise.all([personNotes(kept.id), getTz()]);
  return (
    <Part id="notes" title="Notes">
      <DeskForm action={addNote} submit="Add note" hidden={{ person: kept.id }}>
        <PickField name="kind" label="What it was" choices={NOTE_KINDS} required value="note" />
        <LongField name="body" label="What happened" max={NOTE_MAX} required />
        <p className="text-[14.5px] text-muted">These two replace the follow-up you have now. Empty them if there is nothing left to do.</p>
        <FollowUpFields on={kept.next_on} what={kept.next_what} />
      </DeskForm>
      <Listing state={notes.state} count={notes.rows.length} what="The notes" icon="pencil" empty="No notes yet" hint="Write down a call, a visit or a sale above, so you remember it next time.">
        <Rows label="Notes, newest first">
          {notes.rows.map((n) => <li key={n.id} className="grid gap-1 p-4"><p className="text-[14.5px] text-muted">{noteKindName(n.kind)}, {dayOf(n.created_at, tz)}</p><p className="whitespace-pre-wrap long-text">{noteWords(n.kind, n.body)}</p></li>)}
        </Rows>
      </Listing>
    </Part>
  );
}
