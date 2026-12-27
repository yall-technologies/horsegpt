import Link from "next/link";
import { Card } from "@core/ui";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { addDays, longDate, todayIn } from "@/lib/care-dates";
import { barnWeather } from "@/lib/weather";
import { haulLines } from "../data/settings";
import { haulWarnings } from "../domain/haul-weather";
import { officialAlerts } from "../services/official-alerts";
import { OfficialAlerts } from "./official-alerts-list";

export type RoutePoint = { name: string; day: string; lat: number; lng: number };
const POINTS_MAX = 6;
const NONE = { alerts: [], more: 0 };

async function pointWeather(p: RoutePoint, today: string, days: number, alertsOn: boolean) {
  const [r, alerts] = await Promise.all([barnWeather(p.lat, p.lng, today, days, true), alertsOn ? officialAlerts(p.lat, p.lng) : NONE]);
  return { p, alerts, day: r.ok ? r.forecast.days.find((d) => d.date === p.day) ?? null : null, down: !r.ok };
}

/** The forecast for the day the trailer is at each place, once that day is close enough to have one. */
export async function RouteWeather({ points, days }: { points: RoutePoint[]; days: number }) {
  const today = todayIn(await getTz());
  const last = addDays(today, days - 1);
  const close = points.filter((p) => p.day >= today && p.day <= last), soon = close.slice(0, POINTS_MAX), left = close.slice(POINTS_MAX);
  if (!soon.length) {
    const first = points.map((p) => p.day).sort()[0] ?? today;
    return first < today ? null : <p className="text-muted">The weather for this trip shows here from {longDate(addDays(first, 1 - days))}.</p>;
  }
  const [lines, alertsOn] = await Promise.all([haulLines(), readLiveFlag("weather_official_alerts")]);
  const got = await Promise.all(soon.map((p) => pointWeather(p, today, days, alertsOn)));
  return (
    <Card className="grid gap-3">
      <h3 className="text-[17px]">Weather on the way</h3>
      <ul className="grid gap-3">
        {got.map(({ p, day, down, alerts }, i) => (
          <li key={`${p.name}-${i}`} className="grid gap-1 border-t border-line pt-2 first:border-0 first:pt-0">
            <p className="font-semibold long-text">{p.name}, {longDate(p.day)}</p>
            {day ? <p>{[day.text, day.highF !== null ? `high ${day.highF}°F` : null, day.lowF !== null ? `low ${day.lowF}°F` : null].filter(Boolean).join(", ")}</p>
              : <p className="text-muted">{down ? "The weather service didn't answer for this place. US places only." : "No forecast for that day yet."}</p>}
            {day && haulWarnings(day, lines).map((w) => <p key={w.words} className={w.level === "caution" ? "rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2" : "text-[15px]"}>{w.words}</p>)}
            <OfficialAlerts answer={alerts} />
          </li>
        ))}
      </ul>
      {left.length > 0 && <p>This trip has more places than we check here. Look up the others in <Link href="/weather" className="font-semibold">Weather</Link>: <span className="long-text">{left.map((p) => p.name).join(", ")}</span></p>}
      <p className="text-[14.5px] text-muted">From the US National Weather Service.</p>
    </Card>
  );
}
