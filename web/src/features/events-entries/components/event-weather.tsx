import { barnWeather } from "@/lib/weather";
import { covers } from "../domain/days";
import { Section } from "./section";

const DAYS_AHEAD = 7;

/** The forecast for the show's own days, once they're close enough to have one. Nothing at all when there is none. */
export async function EventWeather({ e, today }: { e: { lat: number | null; lng: number | null; starts_on: string; ends_on: string | null }; today: string }) {
  if (e.lat == null || e.lng == null) return null;
  const w = await barnWeather(e.lat, e.lng, today, DAYS_AHEAD);
  const days = w.ok ? w.forecast.days.filter((d) => covers(e, d.date)) : [];
  if (!days.length) return null;
  return (
    <Section id="weather" title="Weather at the show" sub="From the US National Weather Service.">
      <ul className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {days.map((d) => (
          <li key={d.date} className="rounded-[14px] border border-line bg-card p-3">
            <p className="font-semibold">{d.name}</p>
            <p className="text-[19px] font-bold num">{d.highF != null ? `${Math.round(d.highF)}°` : "–"}<span className="text-[15px] font-normal text-muted"> low {d.lowF != null ? `${Math.round(d.lowF)}°` : "–"}</span></p>
            <p className="text-[14.5px]">{d.text}</p>
            <p className="text-[14.5px] text-muted">{[d.rainPct ? `${d.rainPct}% rain` : "", d.windMph ? `wind ${Math.round(d.windMph)} mph` : ""].filter(Boolean).join(" · ")}</p>
          </li>
        ))}
      </ul>
    </Section>
  );
}
