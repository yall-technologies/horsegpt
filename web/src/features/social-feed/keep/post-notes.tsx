import { getMe } from "@core/supabase/server";
import { socialSwitch } from "../config/switches";
import { myCollections, openNotes } from "./keep-data";
import { CollectForm, KeepTap, NoteForm } from "./keep-forms";

// On a post's own page: add to a collection, Made with AI for the author, and context notes to add or rate.
export async function PostKeepPanel({ postId, mine, publicPost }: { postId: string; mine: boolean; publicPost: boolean }) {
  const me = await getMe();
  if (!me) return null;
  const [notesOn, labelsOn, cols, notes] = await Promise.all([
    socialSwitch("social_context_notes"), socialSwitch("social_ai_labels"), myCollections(), publicPost ? openNotes(postId, me.userId) : Promise.resolve([]),
  ]);
  return (
    <section className="grid gap-3" aria-label="Keep and context">
      <CollectForm post={postId} collections={cols.rows.map((c) => ({ id: c.id, name: c.name }))} />
      {mine && labelsOn && <div className="flex flex-wrap gap-2"><KeepTap what="ai_label" hidden={{ post: postId, on: "1" }} label="Label: Made with AI" /><KeepTap what="ai_label" hidden={{ post: postId, on: "0" }} label="Remove AI label" /></div>}
      {notesOn && publicPost && !mine && (
        <details className="rounded-[14px] border border-line p-3"><summary className="min-h-12 cursor-pointer font-semibold">Context notes{notes.length ? ` (${notes.length})` : ""}</summary>
          <ul className="grid gap-2 py-2">{notes.map((n) => (
            <li key={n.id} className="grid gap-1 border-t border-line pt-2">
              <p className="long-text">{n.body}</p>
              {n.mine ? <p className="text-[14px] text-muted">Your note</p> : (
                <div className="flex flex-wrap gap-2">
                  <KeepTap what="rate" hidden={{ note: n.id, helpful: "1" }} label="Helpful" pressed={n.my_rating === true} />
                  <KeepTap what="rate" hidden={{ note: n.id, helpful: "0" }} label="Not helpful" pressed={n.my_rating === false} />
                  {me.isAdmin && <KeepTap what="remove_note" hidden={{ note: n.id }} label="Remove (admin)" />}
                </div>
              )}
            </li>
          ))}</ul>
          {!notes.some((n) => n.mine) && <NoteForm post={postId} />}
        </details>
      )}
    </section>
  );
}
