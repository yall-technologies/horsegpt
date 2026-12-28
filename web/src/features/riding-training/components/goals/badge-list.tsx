import { Badge } from "@core/ui/badge";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { longDate, ymdIn } from "@/lib/care-dates";
import type { BadgeRow } from "../../data/badges";

export function BadgeList({ rows, failed, tz }: { rows: BadgeRow[]; failed: boolean; tz: string }) {
  const earned = rows.filter((b) => b.earnedAt).length;
  return (
    <section aria-labelledby="badges-h" className="grid content-start gap-3">
      <h2 id="badges-h">Badges</h2>
      {failed ? <ErrorState title="Your badges didn't load." body="Reload the page to try again." /> : (
        <>
          <p className="text-muted">{earned} of {rows.length} earned. They come from your log, so there&apos;s nothing extra to do.</p>
          <ul className="grid grid-cols-2 gap-2" aria-label="Badges">
            {rows.map((b) => (
              <li key={b.badge} className={`grid min-w-0 content-start gap-1 rounded-[14px] border p-3 ${b.earnedAt ? "border-gold-line bg-gold-soft" : "border-line bg-card"}`}>
                <span className="flex flex-wrap items-center gap-1.5 font-semibold long-text">
                  <Icon name={b.earnedAt ? "ribbon" : "lock"} size={18} className={b.earnedAt ? "text-gold-ink" : "text-muted"} />{b.label}
                  {b.isNew && <Badge tone="teal">New</Badge>}
                </span>
                {b.earnedAt ? <span className="text-[14px] text-muted">Earned {longDate(ymdIn(b.earnedAt, tz))}</span>
                  : <span className="text-[14px] text-muted">{b.how} So far: {Math.min(b.have, b.at)} of {b.at}.</span>}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
