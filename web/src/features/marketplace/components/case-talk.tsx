import type { CaseNote } from "../domain/deal-state";
import { Box } from "./section";

/** What buyer, seller and staff wrote about one problem, oldest first. */
export function CaseTalk({ notes, when }: { notes: CaseNote[]; when: (iso: string) => string }) {
  if (!notes.length) return null;
  return (
    <ul className="grid gap-2" aria-label="The talk so far">
      {notes.map((n) => (
        <li key={n.id}>
          <Box className={n.staff ? "bg-side" : ""}>
            <p className="text-[14.5px] text-muted"><span className="font-semibold text-ink">{n.mine ? "You" : n.by_name}</span> <span>{when(n.created_at)}</span></p>
            <p className="max-w-prose whitespace-pre-line long-text">{n.body}</p>
          </Box>
        </li>
      ))}
    </ul>
  );
}
