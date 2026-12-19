import { Skeleton } from "@core/ui";

const CARDS = 6;
const CHIPS = 5;

// State 2 for S01 My Horses home: header and filter chips in place, six card shapes, no guessed count.
export function HorsesLoading() {
  return (
    <div role="status" aria-live="polite" className="grid gap-4">
      <span className="sr-only">Loading your horses…</span>
      <div className="flex items-baseline gap-3"><h1 className="text-[28px]">My Horses</h1><span aria-hidden="true" className="text-muted">…</span></div>
      <div className="flex flex-wrap gap-2">{Array.from({ length: CHIPS }).map((_, i) => <Skeleton key={i} className="h-11 w-24" />)}</div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: CARDS }).map((_, i) => <Skeleton key={i} className="h-36" />)}</div>
    </div>
  );
}
