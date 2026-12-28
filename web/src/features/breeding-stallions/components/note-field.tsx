import { Field, TextArea } from "@/components/care/fields";
import { TEXT } from "../config/limits";

/** A note to the other side, or why there is no box when one of the two is under 18. */
export function NoteField({ id, name = "note", ok }: { id: string; name?: string; ok: boolean }) {
  if (!ok) return <p className="text-[15px]">No note can be sent here because one of you is under 18. A linked parent can write.</p>;
  return <Field label="Note (optional)" htmlFor={id}><TextArea id={id} name={name} maxLength={TEXT.note} /></Field>;
}
