import { Card, ErrorState } from "@core/ui";
import { memberNotes } from "../server/staff";
import { NotOnYet, Section, when } from "./bits";
import { AddNote, RemoveNote } from "./staff-note-forms";

/** Staff-only notes about one member. The member never sees them. */
export async function MemberNotes({ memberId }: { memberId: string }) {
  const r = await memberNotes(memberId);
  return (
    <Section id="notes" title="Private notes" sub="Only staff see these. The member never does.">
      {r.state === "error" ? <ErrorState title="Notes didn't load" body="Reload to try again." />
        : r.state === "missing" ? <NotOnYet what="Private notes" />
        : (
          <Card className="grid gap-3">
            <AddNote member={memberId} />
            {r.rows.length === 0 ? <p className="text-muted">No notes yet. Write down what the next person should know.</p> : (
              <ul className="grid gap-2">
                {r.rows.map((n) => (
                  <li key={n.id} className="grid gap-1 border-t border-line pt-2 text-[15px]">
                    <p className="long-text whitespace-pre-wrap">{n.body}</p>
                    <p className="text-[14px] text-muted">{n.author_name ?? "Former staff"}, {when(n.created_at)}</p>
                    {n.mine && <RemoveNote note={n.id} />}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
    </Section>
  );
}
