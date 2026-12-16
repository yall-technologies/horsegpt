import { BlanketCard } from "@/components/barn/blanket-card";
import { todayIn } from "@/lib/care-dates";
import { getSettings } from "@/lib/data/riding";
import { getTz } from "@/lib/tz";
import { weatherInput } from "@/lib/blanket";
import { barnWeather, type WeatherResult } from "@/lib/weather";

/** Blanket advice for the weather at the member's barn. Pass `result` when the page already loaded the weather. */
export async function BlanketPanel({ result }: { result?: WeatherResult | null }) {
  const s = await getSettings();
  let r = result;
  if (r === undefined) r = s.barn ? await barnWeather(s.barn.lat, s.barn.lon, todayIn(await getTz())) : null;
  const w = r && r.ok ? weatherInput(r.forecast) : null;
  return <BlanketCard weather={w && w.tempF != null ? { tempF: w.tempF, windMph: w.windMph, wet: !!w.wet, highF: w.highF } : null} tempUnit={s.units.temp} />;
}
