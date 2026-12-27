// Weather at the barn: reading api.weather.gov answers and turning them into horse-care warnings.
// Pure logic (no app imports; unit-tested in tests/unit/weather.test.mjs). All temperatures here are °F.

export type Now = { tempF: number | null; humidity: number | null; windMph: number | null; text: string; icon: string | null; at: string | null };
export type Day = { date: string; name: string; highF: number | null; lowF: number | null; text: string; rainPct: number | null; windMph?: number | null;
  /** The hottest hour of the day with the humidity in it, where the hourly answer reaches that day. */ feelsF?: number };
/** Tonight's period for today (the forecast days start tomorrow). */
export type Tonight = { lowF: number | null; text: string; rainPct: number | null; windMph: number | null };
export type Forecast = { place: string; now: Now; days: Day[]; tonight?: Tonight | null };
export type Alert = { level: "info" | "caution" | "danger"; title: string; tips: string[] };

/** NWS heat index (Rothfusz with the usual adjustments), °F. Below 80 °F it is about the temperature. */
export function heatIndex(tF: number, rh: number): number {
  const simple = 0.5 * (tF + 61 + (tF - 68) * 1.2 + rh * 0.094);
  if ((simple + tF) / 2 < 80) return Math.round(simple * 10) / 10;
  let hi = -42.379 + 2.04901523 * tF + 10.14333127 * rh - 0.22475541 * tF * rh - 0.00683783 * tF * tF
    - 0.05481717 * rh * rh + 0.00122874 * tF * tF * rh + 0.00085282 * tF * rh * rh - 0.00000199 * tF * tF * rh * rh;
  if (rh < 13 && tF >= 80 && tF <= 112) hi -= ((13 - rh) / 4) * Math.sqrt((17 - Math.abs(tF - 95)) / 17);
  else if (rh > 85 && tF >= 80 && tF <= 87) hi += ((rh - 85) / 10) * ((87 - tF) / 5);
  return Math.round(hi * 10) / 10;
}

/** NWS wind chill, °F. Only defined at or below 50 °F with wind over 3 mph; otherwise the temperature. */
export function windChill(tF: number, mph: number): number {
  if (tF > 50 || mph <= 3) return tF;
  const v = mph ** 0.16;
  return Math.round((35.74 + 0.6215 * tF - 35.75 * v + 0.4275 * tF * v) * 10) / 10;
}

/** "10 to 15 mph" -> 15 (the top of the range). */
export function parseWind(s: string | null | undefined): number | null {
  const n = (s ?? "").match(/\d+/g);
  return n ? Math.max(...n.map(Number)) : null;
}

type NwsPeriod = {
  name?: string; startTime?: string; isDaytime?: boolean; temperature?: number | null; temperatureUnit?: string;
  probabilityOfPrecipitation?: { value?: number | null } | null; relativeHumidity?: { value?: number | null } | null;
  windSpeed?: string | null; shortForecast?: string; icon?: string | null;
};
type HourlyBody = { properties?: { periods?: NwsPeriod[] } } | null;
/** The most it feels like on each day, hour by hour: heat and humidity together. Hours with no humidity are left out. */
function feelsByDay(hours: NwsPeriod[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const h of hours) {
    const t = toF(h.temperature, h.temperatureUnit), rh = h.relativeHumidity?.value, date = (h.startTime ?? "").slice(0, 10);
    if (t == null || rh == null || !date) continue;
    out.set(date, Math.max(out.get(date) ?? -Infinity, Math.round(heatIndex(t, rh))));
  }
  return out;
}
const toF = (t: number | null | undefined, unit?: string) => (t == null ? null : unit === "C" ? Math.round((t * 9) / 5 + 32) : t);

/** Turn the /points, /forecast and /forecast/hourly answers into what the screens show: now and the next 3 days. `withToday` puts today first, for a trip leaving today. */
export function readForecast(points: unknown, daily: unknown, hourly: unknown, today: string, maxDays = 3, withToday = false): Forecast {
  const rel = (points as { properties?: { relativeLocation?: { properties?: { city?: string; state?: string } } } })?.properties?.relativeLocation?.properties;
  const place = rel?.city ? `${rel.city}${rel.state ? `, ${rel.state}` : ""}` : "";
  const hours = (hourly as HourlyBody)?.properties?.periods ?? [];
  const hp = hours[0], feels = feelsByDay(hours);
  const now: Now = {
    tempF: toF(hp?.temperature, hp?.temperatureUnit), humidity: hp?.relativeHumidity?.value ?? null, windMph: parseWind(hp?.windSpeed),
    text: hp?.shortForecast ?? "", icon: hp?.icon ?? null, at: hp?.startTime ?? null,
  };
  const periods = (daily as { properties?: { periods?: NwsPeriod[] } })?.properties?.periods ?? [];
  const byDate = new Map<string, Day>();
  let tonight: Tonight | null = null;
  for (const p of periods) {
    if ((p.startTime ?? "").slice(0, 10) === today && p.isDaytime === false) {
      tonight = { lowF: toF(p.temperature, p.temperatureUnit), text: p.shortForecast ?? "", rainPct: p.probabilityOfPrecipitation?.value ?? null, windMph: parseWind(p.windSpeed) };
    }
    const date = (p.startTime ?? "").slice(0, 10);
    if (!date || date < today) continue;
    const d = byDate.get(date) ?? { date, name: "", highF: null, lowF: null, text: "", rainPct: null };
    const t = toF(p.temperature, p.temperatureUnit);
    if (p.isDaytime) { d.highF = t; d.text = p.shortForecast ?? d.text; d.name = p.name ?? d.name; }
    else { d.lowF = t; if (!d.text) d.text = p.shortForecast ?? ""; if (!d.name) d.name = p.name ?? ""; }
    const wind = parseWind(p.windSpeed);
    if (wind != null) d.windMph = Math.max(d.windMph ?? 0, wind);
    const rain = p.probabilityOfPrecipitation?.value;
    if (rain != null) d.rainPct = Math.max(d.rainPct ?? 0, rain);
    byDate.set(date, d);
  }
  const days = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).filter((d) => withToday || d.date > today).slice(0, maxDays)
    .map((d) => { const f = feels.get(d.date); return f === undefined ? d : { ...d, feelsF: f }; });
  return { place, now, days, tonight };
}

/**
 * Horse-care warnings for now and the next days. Heat uses the heat index and the "temperature plus humidity" rule
 * of thumb for horses (over 150 a horse struggles to cool itself; over 180 is dangerous). Cold uses wind chill.
 */
export function careAlerts(f: Pick<Forecast, "now" | "days">): Alert[] {
  const out: Alert[] = [];
  const { tempF, humidity, windMph } = f.now;
  const highs = f.days.map((d) => d.highF).filter((x): x is number => x != null);
  const lows = f.days.map((d) => d.lowF).filter((x): x is number => x != null);
  if (tempF != null) {
    const hi = humidity != null ? heatIndex(tempF, humidity) : tempF;
    const sum = humidity != null ? tempF + humidity : null;
    if (hi >= 103 || (sum != null && sum > 180)) {
      out.push({ level: "danger", title: `Dangerous heat (feels like ${Math.round(hi)} °F)`, tips: [
        "Skip hard work today. If you must ride, keep it short and easy, early in the morning.",
        "Shade, moving air and plenty of fresh water. Offer electrolytes or loose salt.",
        "Hose off with cool water and scrape it off; repeat until breathing settles.",
        "Call your vet for fast breathing that won't settle, a dull or wobbly horse, or a temperature over 103 °F.",
      ] });
    } else if (hi >= 90 || (sum != null && sum > 150)) {
      out.push({ level: "caution", title: `Hot${sum != null ? ` (temperature plus humidity ${Math.round(sum)})` : ""}`, tips: [
        "Ride early or late, rest more often, and cool out longer.",
        "Check water troughs twice; horses drink much more in heat.",
        "Watch for heavy sweating that stops, or fast breathing at rest.",
      ] });
    }
    const wc = windMph != null ? windChill(tempF, windMph) : tempF;
    if (wc <= 5) {
      out.push({ level: "danger", title: `Very cold (feels like ${Math.round(wc)} °F)`, tips: [
        "Shelter from the wind matters most. Blanket clipped, thin, old or very young horses.",
        "Feed extra hay: chewing hay keeps a horse warm from the inside.",
        "Break ice and check water often; heated buckets help horses drink and avoid colic.",
      ] });
    } else if (wc <= 32) {
      out.push({ level: "caution", title: `Freezing (feels like ${Math.round(wc)} °F)`, tips: [
        "Check that water isn't frozen, morning and evening.",
        "Give extra hay, and a blanket for clipped or thin horses.",
        "Watch footing: frozen ruts and ice cause slips and bruises.",
      ] });
    }
  }
  if (!out.some((a) => a.level !== "info")) {
    if (highs.some((h) => h >= 95)) out.push({ level: "info", title: "Heat coming", tips: ["Plan rides for early morning in the next few days.", "Check fans, shade and extra water buckets now."] });
    if (lows.some((l) => l <= 20)) out.push({ level: "info", title: "Hard freeze coming", tips: ["Get tank heaters and blankets ready.", "Stock up on hay before the cold arrives."] });
  }
  const rainy = f.days.filter((d) => (d.rainPct ?? 0) >= 60).length;
  if (rainy >= 2) out.push({ level: "info", title: "Wet days ahead", tips: ["Muddy ground: pick hooves daily and watch for thrush and scratches."] });
  if (windMph != null && windMph >= 30) out.push({ level: "caution", title: `Very windy (${windMph} mph)`, tips: ["Horses can be spooky in high wind. Secure loose gear, gates and jump poles."] });
  return out;
}
