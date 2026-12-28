import { Card } from "@core/ui/card";
import { longDate } from "@/lib/care-dates";
import type { BadgeRow } from "../../data/badges";
import { climbWords } from "../../domain/records";
import { M_PER_MILE, distWords, minutesWords, type Units } from "../../domain/ride-words";
import { MINUTES_PER_HOUR, M_PER_KM } from "../../domain/measures";
import type { YearReview } from "../../domain/summary";
import { RecordList } from "./record-list";

const monthName = (ym: string) => new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" }).format(new Date(`${ym}-01T00:00:00Z`));

export function YearInReview({ year, review: r, units, names, badges }: {
  year: number; review: YearReview; units: Units; names: Map<string, string>; badges: { earned: BadgeRow[]; failed: boolean } | null;
}) {
  if (!r.rides) return <p className="text-muted">No rides logged in {year}.</p>;
  const far = r.distanceM / (units === "metric" ? M_PER_KM : M_PER_MILE);
  const stats: [string, string][] = [
    ["Rides", String(r.rides)], ["Hours", (r.minutes / MINUTES_PER_HOUR).toFixed(1)],
    [units === "metric" ? "Kilometers" : "Miles", far.toFixed(1)], ["Climb", climbWords(r.climbM, units)],
  ];
  return (
    <section aria-labelledby="year-h" className="grid gap-4">
      <h2 id="year-h">Your {year}</h2>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map(([k, v]) => <Card key={k}><dt className="text-[14px] font-semibold text-muted">{k}</dt><dd className="num text-[24px] font-bold long-text">{v}</dd></Card>)}
      </dl>
      <Card className="grid gap-2">
        <h3 className="text-[17px]">Horses you rode</h3>
        <ul className="grid gap-1" aria-label="Horses you rode">
          {r.horses.map((h) => (
            <li key={h.animalId ?? "none"} className="flex flex-wrap justify-between gap-2">
              <span className="font-semibold long-text">{h.animalId ? (names.get(h.animalId) ?? "A horse no longer on your list") : "No horse named"}</span>
              <span className="text-muted">{h.rides} {h.rides === 1 ? "ride" : "rides"} · {minutesWords(h.minutes)} · {h.pct}% of your {r.shareBy === "time" ? "time" : "rides"}</span>
            </li>
          ))}
        </ul>
      </Card>
      {r.bestMonth && (
        <Card><h3 className="text-[17px]">Month with the most time</h3>
          <p>{monthName(r.bestMonth.month)}: {r.bestMonth.rides} {r.bestMonth.rides === 1 ? "ride" : "rides"}, {minutesWords(r.bestMonth.minutes)}, {distWords(r.bestMonth.distanceM, units)}</p></Card>
      )}
      {r.longest && <div className="grid gap-2"><h3 className="text-[17px]">Longest ride</h3><RecordList records={[r.longest]} label="Longest ride" /></div>}
      <div className="grid gap-2">
        <h3 className="text-[17px]">Records set in {year}</h3>
        {r.recordsSet.length ? <RecordList records={r.recordsSet} label={`Records set in ${year}`} /> : <p className="text-muted">No new personal records in {year}.</p>}
      </div>
      {badges && (
        <Card className="grid gap-2">
          <h3 className="text-[17px]">Badges earned in {year}</h3>
          {badges.failed ? <p>Your badges didn&apos;t load. Reload the page to try again.</p> : badges.earned.length ? (
            <ul className="grid gap-1" aria-label="Badges earned">
              {badges.earned.map((b) => <li key={b.badge}><span className="font-semibold">{b.label}</span> <span className="text-muted">{longDate(b.earnedAt!)}</span>{b.isNew ? " · New" : ""}</li>)}
            </ul>
          ) : <p className="text-muted">None earned in {year}.</p>}
        </Card>
      )}
    </section>
  );
}
