import type { Best } from "@/lib/best-results";
import { Figure } from "./figure";

const LABEL = { fastest: "Best time", highest: "Best score", lowest: "Best score" } as const;
const noteOf = (b: Best) => (b.win === "lowest" ? `${b.sport}, lowest score wins` : b.sport);

/** One figure for each sport's best. */
export function BestFigures({ bests }: { bests: Best[] }) {
  if (!bests.length) return <Figure label="Best time or score" value="—" />;
  return bests.map((b) => <Figure key={b.sport} label={LABEL[b.win]} note={noteOf(b)} value={b.win === "fastest" ? `${b.value.toFixed(3)} s` : String(b.value)} />);
}

/** Says which sports have results here but no best, and why. */
export function NoBestNote({ sports }: { sports: string[] }) {
  if (!sports.length) return null;
  return <p className="text-[15px] text-muted">No best is picked for {sports.join(", ")}: we don&apos;t hold a rule that lets results from different shows be compared.</p>;
}
