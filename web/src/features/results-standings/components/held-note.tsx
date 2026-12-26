import { count, day } from "@/components/results/format";
import { heldOf } from "../domain/held";
import type { RecordLine } from "../domain/lines";

/** Since when we hold results here and from where, so nobody reads a total as a whole career. */
export function HeldNote({ lines }: { lines: RecordLine[] }) {
  const h = heldOf(lines);
  return (
    <p className="text-[15px] text-muted" data-testid="held-note">
      {h.since && <><span>We hold results from</span> <strong className="text-ink">{day(h.since)}</strong> <span>to</span> <strong className="text-ink">{day(h.until)}</strong>. </>}
      <span>Sources:</span> {h.sources.map((s) => `${s.name} (${count(s.results)})`).join(", ")}.
    </p>
  );
}
