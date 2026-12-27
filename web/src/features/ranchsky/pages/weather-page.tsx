import Link from "next/link";
import { BlanketPanel } from "@/components/barn/blanket-panel";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { WeatherView } from "@/components/riding/weather";
import { todayIn } from "@/lib/care-dates";
import { getSettings } from "@/lib/data/riding";
import { barnWeather } from "@/lib/weather";
import { getTz } from "@core/config/tz";
import { liveNumbers } from "@core/policy/live";
import { Card, PageHeader } from "@core/ui";
import { TripRemove } from "@features/travel-hauling/server";
import { dropPlaceAction } from "../actions/drop-place";
import { GroundLog } from "../components/ground-log";
import { PlaceForm } from "../components/place-form";
import { PlacePicker } from "../components/place-picker";
import { PlaceWeather } from "../components/place-weather";
import { weatherPlaces } from "../data/weather-places";

export async function WeatherPage({ searchParams }: { searchParams: Promise<{ place?: string }> }) {
  const [{ place: asked }, s, tz, places, { weather_days: days }] = await Promise.all([searchParams, getSettings(), getTz(), weatherPlaces(), liveNumbers(["weather_days"])]);
  const today = todayIn(tz);
  const extra = places.rows.find((p) => p.id === asked) ?? (s.barn ? undefined : places.rows[0]);
  const spot = extra ? { label: extra.label, lat: extra.lat, lon: extra.lng } : s.barn;
  const result = spot ? await barnWeather(spot.lat, spot.lon, today, days) : null;
  const choices = [
    ...(s.barn ? [{ href: "/weather", label: "Barn", on: !extra }] : []),
    ...places.rows.map((p) => ({ href: `/weather?place=${p.id}`, label: p.label, on: p.id === extra?.id })),
  ];
  return (
    <div className="grid max-w-3xl gap-5">
      <PageHeader title={extra ? `Weather: ${extra.label}` : "Weather at the barn"}
        sub={s.barn && !extra ? <>For {s.barn.label}. <Link href="/settings#barn">Change</Link></> : "Now, the days ahead, official warnings, and heat or cold tips for horses."} />
      {places.failed && <p role="alert" className="error-box">Your saved places didn&rsquo;t load. Reload the page.</p>}
      <PlacePicker choices={choices} />
      {s.state === "missing" ? <NotSwitchedOn what="Weather at the barn" />
        : spot ? <PlaceWeather place={spot} result={result} units={s.units} title={extra ? `Weather for ${extra.label}` : undefined} />
          : <WeatherView barn={null} result={null} units={s.units} />}
      {!extra && s.state !== "missing" && <BlanketPanel result={result} />}
      {extra && <TripRemove action={dropPlaceAction} fields={{ place: extra.id }} label="Remove this place" confirmLabel="Tap again to remove this place" />}
      <Card className="grid gap-3"><h2 className="text-[20px]">Add another place</h2><p className="text-muted">A show ground, a second barn or a stop on the road. US places only.</p><PlaceForm /></Card>
      <p className="text-[14.5px] text-muted">From the US National Weather Service, updated about every 15 minutes. Care tips are general advice; your vet knows your horse best.</p>
      <GroundLog today={today} />
    </div>
  );
}
