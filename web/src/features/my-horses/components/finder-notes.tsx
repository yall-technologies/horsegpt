import { Badge } from "@core/ui";
import { fmtDay } from "@/lib/care-dates";
import type { SavedNote } from "../domain/finder-note";

export function FinderNotes({ notes }: { notes: SavedNote[] }) {
  if (!notes.length) return <p className="text-muted">No notes yet. When someone scans the tag and writes to you, you get a notice and it shows here.</p>;
  return (
    <ul className="grid gap-2" data-testid="finder-notes">
      {notes.map((n) => (
        <li key={n.id} className="grid gap-1 rounded-[14px] border border-line bg-card p-4">
          <p className="flex flex-wrap items-center gap-2 text-muted">{fmtDay(n.created_at)}{n.is_new && <Badge tone="ok">New</Badge>}</p>
          <p className="long-text whitespace-pre-wrap">{n.body}</p>
          {n.place && <p className="long-text"><span className="font-semibold">Where: </span>{n.place}</p>}
          {n.reach && <p className="long-text"><span className="font-semibold">Reach them: </span>{n.reach}</p>}
        </li>
      ))}
    </ul>
  );
}
