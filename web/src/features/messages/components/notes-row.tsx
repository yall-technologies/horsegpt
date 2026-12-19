import Link from "next/link";
import { comeBackReads } from "../services/come-back-reads";
import { switchOn } from "../services/switch-on";
import { comeBackAction } from "../actions/come-back-action";
import { NOTE_MAX } from "../domain/come-back";

// The Notes row atop the inbox: short updates ("At the show till Sunday") from me and the people I follow or chat
// with, gone after the hours set in Admin. Reply opens a chat with that person.
export async function NotesRow() {
  if (!(await switchOn("messages_notes_on"))) return null;
  const { notes } = await comeBackReads({ notes: true });
  const mine = notes.find((n) => n.mine);
  return (
    <section aria-label="Notes" className="grid gap-2 py-2">
      {notes.filter((n) => !n.mine).length > 0 && (
        <ul className="flex gap-2 overflow-x-auto pb-1">
          {notes.filter((n) => !n.mine).map((n) => (
            <li key={n.userId} className="grid min-w-[160px] max-w-[220px] gap-1 rounded-[14px] border border-line bg-card px-3 py-2">
              <span className="text-[13.5px] font-semibold text-muted">{n.name}</span>
              <span className="text-[15px]">{n.body}</span>
              {n.memberNo && <Link href={`/messages/new?member=${n.memberNo}`} className="inline-flex min-h-11 items-center text-[14px] font-semibold">Reply</Link>}
            </li>
          ))}
        </ul>
      )}
      <details className="rounded-[14px] border border-line bg-card px-4">
        <summary className="flex min-h-12 cursor-pointer items-center font-semibold">{mine ? `Your note: ${mine.body}` : "Share a note"}</summary>
        <div className="grid gap-2 pb-3">
          <form action={comeBackAction} className="grid gap-2 sm:grid-cols-[1fr_auto_auto] sm:items-end">
            <input type="hidden" name="tool" value="note_set" />
            <label className="grid gap-1 font-semibold">Your note<input name="body" required maxLength={NOTE_MAX} defaultValue={mine?.body ?? ""} className="input font-normal" placeholder="At the show till Sunday" /></label>
            <label className="grid gap-1 font-semibold">Who sees it
              <select name="audience" defaultValue={mine?.audience ?? ""} className="input min-h-11 w-auto font-normal">
                <option value="">Starting choice</option><option value="public">Every member</option><option value="followers">My followers</option>
              </select>
            </label>
            <button type="submit" className="btn btn-primary min-h-11">Share note</button>
          </form>
          {mine && <form action={comeBackAction}><input type="hidden" name="tool" value="note_clear" /><button type="submit" className="btn btn-ghost min-h-11">Clear my note</button></form>}
        </div>
      </details>
    </section>
  );
}
