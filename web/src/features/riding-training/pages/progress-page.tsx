import type { Metadata } from "next";
import { BarChart } from "../components/ride/bar-chart";
import { HorseFilter } from "../components/ride/horse-filter";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { getUnits } from "../data/units";
import { weeklySummary } from "../data/rides";
import { distWords, fromMetres, minutesWords, mondayOf, runWords, ymdAdd } from "../domain/ride-core";
import { getTz } from "@core/config/tz";
import { DAYS_PER_WEEK } from "../domain/measures";
import { ISO_DATE_CHARS } from "@core/config/units";

const TENTHS = 10;

export const progressMetadata: Metadata = { title: "Progress" };
const WEEKS = 12;
const short = (ymd: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${ymd}T00:00:00Z`));

export async function ProgressPage({ searchParams }: { searchParams: Promise<{ horse?: string }> }) {
  const sp = await searchParams;
  const tz = await getTz();
  const today = todayIn(tz);
  const first = ymdAdd(mondayOf(today), -DAYS_PER_WEEK * (WEEKS - 1));
  const horses = await listHorses();
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  const horseId = sp.horse && names.has(sp.horse) ? sp.horse : null;
  const [sum, units] = await Promise.all([weeklySummary(horseId, first, today), getUnits()]);
  const byWeek = new Map(sum.rows.map((r) => [String(r.week).slice(0, ISO_DATE_CHARS), r]));
  const weeks = Array.from({ length: WEEKS }, (_, i) => {
    const wk = ymdAdd(first, i * DAYS_PER_WEEK);
    const r = byWeek.get(wk);
    return { wk, label: short(wk), sessions: r?.sessions ?? 0, minutes: r?.minutes ?? 0, distance: r?.distance_m ?? 0, best: r?.best_run_ms ?? null, how: r?.avg_how ?? null };
  });
  const tot = weeks.reduce((s, w) => ({ sessions: s.sessions + w.sessions, minutes: s.minutes + w.minutes, distance: s.distance + w.distance }), { sessions: 0, minutes: 0, distance: 0 });
  const bests = weeks.map((w) => w.best).filter((v): v is number => v != null);
  const unit = units === "metric" ? "km" : "mi";
  return (
    <>
      <PageHeader title="Progress" sub={`The last ${WEEKS} weeks${horseId ? ` with ${names.get(horseId)}` : ""}. Weeks start on Monday.`} />
      <div className="mb-4"><HorseFilter horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} current={horseId ?? ""} path="/ride/progress" /></div>
      {sum.failed ? (
        <ErrorState title="Your progress didn't load." body="It may be a weak signal. Reload the page to try again." />
      ) : tot.sessions === 0 ? (
        <EmptyState icon="today" title="Nothing to chart yet" body="Log a few rides or sessions and your weekly progress shows up here." action={{ label: "Log a session", href: "/ride/log" }} />
      ) : (
        <div className="grid gap-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <Card><p className="text-[14px] font-semibold text-muted">Sessions</p><p className="num text-[26px] font-bold">{tot.sessions}</p></Card>
            <Card><p className="text-[14px] font-semibold text-muted">Time</p><p className="num text-[26px] font-bold">{minutesWords(tot.minutes)}</p></Card>
            <Card><p className="text-[14px] font-semibold text-muted">Distance</p><p className="num text-[26px] font-bold">{distWords(tot.distance, units)}</p></Card>
            <Card><p className="text-[14px] font-semibold text-muted">Best run time</p><p className="num text-[26px] font-bold">{bests.length ? runWords(Math.min(...bests)) : "None yet"}</p></Card>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <Card><BarChart title="Sessions a week" rows={weeks.map((w) => ({ label: w.label, value: w.sessions }))} fmt={(v) => String(v)} /></Card>
            <Card><BarChart title="Minutes a week" rows={weeks.map((w) => ({ label: w.label, value: w.minutes }))} fmt={(v) => `${v} min`} /></Card>
            <Card><BarChart title={`Distance a week (${unit})`} rows={weeks.map((w) => ({ label: w.label, value: Math.round(fromMetres(w.distance, units) * TENTHS) / TENTHS }))} fmt={(v) => `${v} ${unit}`} /></Card>
          </div>
          <Card>
            <h2 className="mb-3">Week by week</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-[15px]">
                <caption className="sr-only">Sessions, minutes, distance, best run time and how it went, each week</caption>
                <thead><tr className="border-b border-line">{["Week of", "Sessions", "Minutes", "Distance", "Best run", "How it went"].map((t) => <th key={t} scope="col" className="py-2 pr-3 font-semibold">{t}</th>)}</tr></thead>
                <tbody>
                  {[...weeks].reverse().map((w) => (
                    <tr key={w.wk} className="border-b border-line last:border-0">
                      <th scope="row" className="py-2 pr-3 font-semibold">{w.label}</th>
                      <td className="py-2 pr-3">{w.sessions}</td><td className="py-2 pr-3">{w.minutes}</td>
                      <td className="py-2 pr-3">{w.distance ? distWords(w.distance, units) : "0"}</td>
                      <td className="py-2 pr-3">{w.best ? runWords(w.best) : "–"}</td><td className="py-2 pr-3">{w.how ? `${w.how} of 5` : "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </>
  );
}
