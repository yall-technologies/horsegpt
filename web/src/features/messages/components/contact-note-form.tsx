import { comeBackReads } from "../services/come-back-reads";
import { switchOn } from "../services/switch-on";
import { comeBackAction } from "../actions/come-back-action";
import { CONTACT_NOTE_MAX } from "../domain/come-back";

// In Chat info of a 1:1 chat: a private note about this person that only I see ("owes for two rounds of hay").
export async function ContactNoteForm({ threadId, userId }: { threadId: string; userId: string }) {
  if (!(await switchOn("messages_contact_notes_on"))) return null;
  const { contactNote } = await comeBackReads({ contact: userId });
  return (
    <form action={comeBackAction} className="grid gap-2">
      <input type="hidden" name="tool" value="contact_note" /><input type="hidden" name="user" value={userId} /><input type="hidden" name="thread" value={threadId} />
      <label className="grid gap-1 font-semibold">Private note (only you see it)
        <textarea name="body" rows={2} maxLength={CONTACT_NOTE_MAX} defaultValue={contactNote ?? ""} className="input font-normal" />
      </label>
      <button type="submit" className="btn btn-secondary min-h-11 justify-self-start">Save note</button>
    </form>
  );
}
