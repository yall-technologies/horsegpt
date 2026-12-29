import Link from "next/link";
import { BlanketCard } from "@/components/barn/blanket-card";
import { BlanketPlanner, type PlannerHorse } from "@/components/barn/blanket-planner";
import { todayIn } from "@/lib/care-dates";
import { listBlanketProfiles, listOwnBlankets } from "@/lib/data/blanket";
import { callName, listHorses } from "@/lib/data/care";
import { getSettings } from "@/lib/data/riding";
import { getTz } from "@core/config/tz";
import type { BarnScope } from "@/lib/barn-scope";
import { ageGroup, DEFAULT_PROFILE, weatherInput } from "@/lib/blanket";
import { barnWeather, type WeatherResult } from "@/lib/weather";

/** Blanket advice for the weather at the member's barn: a quick card, then a 7-day plan and the whole barn tonight. `result` is the weather the page already loaded (3 days); the plan asks for 7 (same cached call). `scope` keeps it to one barn's horses and blankets. */
export async function BlanketPanel({ result, showLink = true, scope = null }: { result?: WeatherResult | null; showLink?: boolean; scope?: BarnScope | null }) {
  const s = await getSettings();
  const today = todayIn(await getTz());
  const week = s.barn ? await barnWeather(s.barn.lat, s.barn.lon, today, 7) : null;
  const r = week && week.ok ? week : result ?? week;
  const w = r && r.ok ? weatherInput(r.forecast) : null;
  const [horses, saved, own] = await Promise.all([listHorses(), listBlanketProfiles(), listOwnBlankets(scope)]);
  const byHorse = new Map(saved.rows.map((x) => [x.horseId, x.profile]));
  const year = Number(today.slice(0, 4));
  const list: PlannerHorse[] = horses.rows.filter((h) => !scope || scope.here(h.id)).map((h) => ({
    id: h.id, name: callName(h), saved: byHorse.has(h.id),
    profile: byHorse.get(h.id) ?? { ...DEFAULT_PROFILE, age: ageGroup(h.foalYear, year) },
  }));
  const forecast = r && r.ok ? { ...r.forecast, days: r.forecast.days.map((d) => ({ ...d })) } : null;
  return (
    <div className="grid gap-5">
      <BlanketCard weather={w && w.tempF != null ? { tempF: w.tempF, windMph: w.windMph, wet: !!w.wet, highF: w.highF } : null} tempUnit={s.units.temp} />
      <BlanketPlanner forecast={forecast} horses={list} blankets={own.rows} tempUnit={s.units.temp} />
      {showLink && <p className="text-[15px]"><Link href="/tools/blankets">Your blankets, sizing and how to measure</Link></p>}
    </div>
  );
}
