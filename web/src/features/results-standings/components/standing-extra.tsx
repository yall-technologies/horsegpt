import { day, usd } from "@/components/results/format";
import type { StandingFacts } from "../data/standing-facts";
import type { StandRow } from "../domain/standing-depth";

/** Under a name on a board: places gained or lost, and the money to the finals line. */
export function StandingExtra({ facts, row }: { facts: StandingFacts; row: StandRow }) {
  const { gap, moved } = facts.of(row);
  if (!gap && !moved) return null;
  return (
    <span className="block text-[14px] text-muted" data-testid="standing-extra">
      {moved ? <span className={moved > 0 ? "font-semibold text-ok" : "font-semibold text-error"}>{moved > 0 ? "Up" : "Down"} <span className="num">{Math.abs(moved)}</span></span> : null}
      {moved && gap ? " · " : null}
      {gap && <><span className="font-semibold text-ink num">{usd(gap.money)}</span> <span>{gap.side === "in" ? "ahead of" : "behind"}</span> #{gap.against}</>}
    </span>
  );
}

/** What the lines under each name mean. */
export function StandingNote({ facts }: { facts: StandingFacts }) {
  if (facts.finals === null && !facts.since) return null;
  return (
    <p className="text-[15px] text-muted">
      {facts.finals !== null && <><span>The finals take the top</span> <strong className="text-ink num">{facts.finals}</strong>. <span>Under each name is how far they are from that line.</span> </>}
      {facts.since && <><span>Up and down compare with</span> {day(facts.since)}.</>}
    </p>
  );
}
