import type { Metadata } from "next";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { getTz } from "@core/config/tz";
import { todayIn, ymdIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { WeekCompare } from "../components/goals/week-compare";
import { YearInReview } from "../components/goals/year-review";
import { loadAllRides } from "../data/all-logs";
import { loadBadges } from "../data/badges";
import { loadRideRules } from "../data/load-rules";
import { getUnits } from "../data/units";
import { isRide } from "../domain/records";
import { weekCompare, yearReview, yearsOf } from "../domain/summary";

export const summaryMetadata: Metadata = { title: "Your riding summary" };

export async function SummaryPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const rules = await loadRideRules();
  const header = <PageHeader title="Your riding summary" sub="This week against last week, and your year in the saddle." />;
  if (!rules.on.summaries) return <>{header}<EmptyState icon="today" title="This is switched off right now" body="Your rides are still saved." action={{ label: "Back to riding", href: "/ride" }} /></>;
  const sp = await searchParams;
  const tz = await getTz();
  const today = todayIn(tz);
  const [all, horses, units, badges] = await Promise.all([loadAllRides(), listHorses(), getUnits(), rules.on.badges ? loadBadges() : null]);
  if (all.failed) return <>{header}<ErrorState title="Your summary didn't load." body="It may be a weak signal. Reload the page to try again." /></>;
  if (!all.rows.some(isRide)) return <>{header}<EmptyState icon="today" title="No rides to add up yet" body="Log or track a ride and your week and year show up here." action={{ label: "Log a session", href: "/ride/log" }} /></>;
  const years = yearsOf(all.rows, today);
  const year = years.find((y) => String(y) === sp.year) ?? years[0]!;
  const earned = (badges?.rows ?? []).flatMap((b) => (b.earnedAt ? [{ ...b, earnedAt: ymdIn(b.earnedAt, tz) }] : [])).filter((b) => b.earnedAt.startsWith(`${year}-`));
  return (
    <>
      {header}
      <WeekCompare {...weekCompare(all.rows, today)} units={units} />
      <nav aria-label="Pick a year" className="mb-4 flex flex-wrap gap-2">
        {years.map((y) => (
          <ButtonLink key={y} href={`/ride/summary?year=${y}`} size="sm" variant={y === year ? "primary" : "secondary"} aria-current={y === year ? "page" : undefined}>{y}</ButtonLink>
        ))}
      </nav>
      <YearInReview year={year} review={yearReview(all.rows, year, units, rules.outlierMph)} units={units}
        names={new Map(horses.rows.map((h) => [h.id, callName(h)]))} badges={badges ? { earned, failed: badges.failed } : null} />
    </>
  );
}
