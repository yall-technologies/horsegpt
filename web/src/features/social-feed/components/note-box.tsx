import type { FeedPost } from "@/lib/social-card";
import { buttonClass } from "@core/ui/button";
import { ConfirmButton } from "@core/ui/confirm-button";
import { noteDo } from "../actions/note-do";
import { writeNote } from "../actions/write-note";
import { noteCards, type Note } from "../data/notes";
import { QuickForm } from "./quick-form";

const NOTE_MAX = 500;

function NoteRow({ n }: { n: Note }) {
  const vote = (what: "helpful" | "not_helpful", label: string, on: boolean) => <QuickForm action={noteDo} hidden={{ note: n.id, what }}><button type="submit" aria-pressed={on} className={buttonClass(on ? "gold" : "secondary", "sm")}>{label}</button></QuickForm>;
  return (
    <li className="grid gap-2 border-t border-line py-3 first:border-0">
      <p className="long-text">{n.body}</p>
      {n.source_url && <a href={n.source_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-12 items-center font-semibold">Where it comes from</a>}
      <p className="text-[14.5px] text-muted">{n.shows ? "Shows on the post." : "Waiting for more members to say it helps."}</p>
      {n.mine ? <QuickForm action={noteDo} hidden={{ note: n.id, what: "delete" }}><ConfirmButton label="Delete my note" confirmLabel="Tap again to delete it" className={buttonClass("danger", "sm")} /></QuickForm>
        : <div className="flex flex-wrap gap-2">{vote("helpful", "This helps", n.my_vote === true)}{vote("not_helpful", "It doesn't", n.my_vote === false)}
          <QuickForm action={noteDo} hidden={{ note: n.id, what: n.staff ? "hide" : "report" }}><ConfirmButton label={n.staff ? "Hide the note" : "Report the note"} confirmLabel={n.staff ? "Tap again to hide it" : "Tap again to report it"} className={buttonClass("ghost", "sm")} /></QuickForm></div>}
    </li>
  );
}

/** Notes members add when a public post leaves something out. One shows on the post when enough of them, on both sides, say it helps. */
export async function NoteBox({ post }: { post: FeedPost }) {
  const notes = await noteCards(post.id), mine = notes.rows.some((n) => n.mine);
  if (!post.more.can_note && !notes.rows.length) return null;
  return (
    <details className="rounded-[14px] border border-line bg-card px-4">
      <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Something missing or wrong?{notes.rows.length > 0 && ` (${notes.rows.length})`}</summary>
      {notes.rows.length > 0 && <ul>{notes.rows.map((n) => <NoteRow key={n.id} n={n} />)}</ul>}
      {post.more.can_note && !mine && (
        <QuickForm action={writeNote} hidden={{ post: post.id }} className="gap-2 pb-4">
          <label htmlFor="note-body" className="font-semibold">Add what readers should know</label>
          <textarea id="note-body" name="body" rows={3} maxLength={NOTE_MAX} required className="input py-3" />
          <label htmlFor="note-source" className="font-semibold">Link that shows it (optional)</label>
          <input id="note-source" name="source" type="url" placeholder="https://" className="input min-h-12" />
          <button type="submit" className={buttonClass("primary", "sm", "justify-self-start")}>Add the note</button>
          <p className="text-[14.5px] text-muted">Your name isn&rsquo;t shown on it.</p>
        </QuickForm>
      )}
    </details>
  );
}
