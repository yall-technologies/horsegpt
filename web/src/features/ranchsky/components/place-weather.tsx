import { WeatherView } from "@/components/riding/weather";
import type { BarnPlace } from "@/lib/data/riding";
import type { Units } from "@/lib/units";
import type { WeatherResult } from "@/lib/weather";
import { readLiveFlag } from "@core/policy/live-flag";
import { OfficialAlerts, officialAlerts } from "@features/travel-hauling/server";

/** One place: the weather service's own warnings first, then now and the days ahead. */
export async function PlaceWeather({ place, result, units, title }: { place: BarnPlace; result: WeatherResult | null; units: Units; title?: string }) {
  const alerts = result?.ok && (await readLiveFlag("weather_official_alerts")) ? await officialAlerts(place.lat, place.lon) : [];
  return (
    <>
      <OfficialAlerts alerts={alerts} />
      <WeatherView barn={place} result={result} units={units} title={title} />
    </>
  );
}
