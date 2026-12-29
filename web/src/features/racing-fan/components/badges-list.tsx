import { Badge } from "@core/ui/badge";
import { TOP_SHOWN } from "../config/limits";
import { badgesOf, readBadges, type BadgeKind } from "../domain/game";

const MORE: Record<BadgeKind, [string, string]> = {
  picks: ["race picked", "races picked"], winners: ["winner", "winners"], exactas: ["time first and second in order", "times first and second in order"],
  surprises: ["surprise winner", "surprise winners"], streak: ["winner in a row", "winners in a row"], days: ["day in a row", "days in a row"],
};

/** Badges I earned, and the ones closest to earning. */
export function BadgesList({ rules, have }: { rules: string; have: Record<BadgeKind, number> }) {
  const all = readBadges(rules);
  const { earned, next } = badgesOf(all, have);
  const near = [...next].sort((a, b) => a.left - b.left).slice(0, TOP_SHOWN);
  return (
    <section aria-labelledby="badges-h" className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
      <h2 id="badges-h" className="text-[18px]">My badges</h2>
      {!all.length ? <p className="text-muted">Badges didn&rsquo;t load. Try again in a minute.</p> : (
        <>
          {earned.length ? (
            <ul className="flex flex-wrap gap-2" aria-label="Earned">{earned.map((b) => <li key={b.name}><Badge tone="gold" className="long-text">{b.name}</Badge></li>)}</ul>
          ) : <p className="text-muted">No badges yet. Your first one is close.</p>}
          {near.length > 0 && (
            <ul className="grid gap-1" aria-label="Next badges">
              {near.map(({ badge, left }) => <li key={badge.name} className="text-[15px] long-text">{left} more {MORE[badge.kind][left === 1 ? 0 : 1]} to <strong>{badge.name}</strong></li>)}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
