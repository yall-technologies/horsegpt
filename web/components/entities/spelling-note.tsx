import { CLOSE_SPELLINGS } from "@/lib/spelling-core";

/** Says that a search was run again with a closer spelling. Shows nothing when the typed words were used. */
export function SpellingNote({ typed, spelling }: { typed: string; spelling: string | null }) {
  if (!spelling) return null;
  return (
    <p role="status" data-testid="spelling-note" className="rounded-[12px] border border-line bg-side px-3.5 py-2.5 text-[15px] long-text">
      Nothing matches “{typed}”. Showing {spelling === CLOSE_SPELLINGS ? CLOSE_SPELLINGS : <strong className="capitalize">{spelling}</strong>} instead.
    </p>
  );
}
