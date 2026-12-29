import { longDate, todayIn } from "@/lib/care-dates";
import { recentGiven } from "@/lib/data/medicine";
import { WITHDRAWAL_WARNING, clearance } from "@/lib/withdrawal";
import { getTz } from "@core/config/tz";
import { Badge } from "@core/ui/badge";
import { healthLists } from "../data/lists";
import { lastGiven } from "../domain/last-given";
import { SourceLinks } from "./source-links";

const CLEAR_DAYS = 120;

/** Days until each horse is clear to compete, from the last dose of each medicine. The ones still waiting come first. */
export async function ClearList({ names }: { names: ReadonlyMap<string, string> }) {
  const [tz, recent, lists] = await Promise.all([getTz(), recentGiven(CLEAR_DAYS), healthLists()]);
  const today = todayIn(tz), waiting = (c: ReturnType<typeof clearance>) => Number(c.known && !c.clear);
  const rows = lastGiven(recent.rows).filter((x) => names.has(x.horseId)).map((x) => ({ ...x, c: clearance(x.drug, x.on, today, lists.withdrawals) }))
    .sort((a, b) => waiting(b.c) - waiting(a.c) || b.on.localeCompare(a.on));
  return (
    <section aria-labelledby="h-clear" className="grid gap-3">
      <h2 id="h-clear">Competition clearance</h2>
      <p className="text-muted">Days until the published detection time has passed, from the last dose given in the last 4 months.</p>
      {recent.state !== "ok" ? <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft p-3">The doses given didn&apos;t load. Reload the page before you go by this.</p>
        : rows.length === 0 ? <p className="text-muted">No doses are logged here from the last 4 months, so this can&apos;t say when a horse is clear. Log each dose you give and the wait shows here.</p> : (
        <ul className="grid gap-2">
          {rows.map((x) => (
            <li key={`${x.horseId}:${x.drug}`} className="flex flex-wrap items-center gap-2 rounded-[12px] border border-line bg-card px-4 py-3">
              <span className="min-w-0 flex-1 long-text"><span className="font-semibold">{names.get(x.horseId)}</span>: {x.drug}, last given {longDate(x.on)}</span>
              {x.c.known ? (x.c.days === 0 ? <Badge tone="neutral">Allowed, with limits</Badge> : x.c.clear ? <Badge tone="ok">Clear</Badge> : <Badge tone="warn">{x.c.daysLeft} more day{x.c.daysLeft === 1 ? "" : "s"}</Badge>) : <Badge tone="neutral">Ask your vet</Badge>}
              <span className="w-full text-[15.5px] text-muted">{x.c.message}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-[15.5px] text-muted long-text">{WITHDRAWAL_WARNING}</p>
      <p className="text-[15px] text-muted">Source: <SourceLinks sources={lists.sources.withdrawal} />. Only drugs on that list have a number here. Anything else says &quot;Ask your vet&quot;.</p>
    </section>
  );
}
