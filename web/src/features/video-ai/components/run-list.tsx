import { ButtonLink } from "@core/ui/button";
import type { RunCard } from "../domain/run-types";
import { RunCardLink } from "./run-card";

/** Run cards in a grid. */
export function RunList({ runs, pictures }: { runs: RunCard[]; pictures: Record<string, string> }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {runs.map((r) => (
        <li key={r.run_id} className="min-w-0"><RunCardLink run={r} picture={r.poster_path ? pictures[r.poster_path] : undefined} /></li>
      ))}
    </ul>
  );
}

/** Links to the page before and the page after, when there is one. */
export function Pager({ newer, older }: { newer: string | null; older: string | null }) {
  if (!newer && !older) return null;
  return (
    <nav aria-label="More runs" className="mt-4 flex flex-wrap justify-between gap-2">
      {newer ? <ButtonLink href={newer} size="sm" icon="chevronLeft">Back a page</ButtonLink> : <span />}
      {older && <ButtonLink href={older} size="sm" icon="chevronRight">Next page</ButtonLink>}
    </nav>
  );
}
