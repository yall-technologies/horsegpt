import type { Best, NoBest, Why } from "@/lib/best-results";
import { Figure } from "./figure";

const LABEL = { fastest: "Best time", highest: "Best score", lowest: "Best score" } as const;
const noteOf = (b: Best) => (b.win === "lowest" ? `${b.sport}, lowest score wins` : b.sport);

/** One figure for each sport's best. */
export function BestFigures({ bests }: { bests: Best[] }) {
  if (!bests.length) return <Figure label="Best time or score" value="—" />;
  return bests.map((b) => <Figure key={b.sport} label={LABEL[b.win]} note={noteOf(b)} value={b.win === "fastest" ? `${b.value.toFixed(3)} s` : String(b.value)} />);
}

const REASON: Record<Why, string> = {
  rule: "we don't hold a rule that lets results from different shows be compared",
  range: "the results we hold are totals of several rides or judges, or can't be right for one run",
  source: "the results we hold come from lists that mix different rules and phases",
};

/** Says which sports have results here but no best, and why. */
export function NoBestNote({ sports }: { sports: NoBest[] }) {
  return (["rule", "range", "source"] as const).map((why) => {
    const named = sports.filter((s) => s.why === why).map((s) => s.sport);
    return named.length > 0 && <p key={why} className="text-[15px] text-muted">No best is picked for {named.join(", ")}: {REASON[why]}.</p>;
  });
}
