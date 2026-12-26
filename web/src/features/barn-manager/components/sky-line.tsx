import Link from "next/link";
import { Icon } from "@core/ui";
import type { BarnSky } from "../data/weather";
import { dots } from "../domain/say";

/** The weather in one line, with what it means for turnout. */
export function SkyLine({ sky }: { sky: BarnSky }) {
  if (sky.place === null) return <p className="text-muted">No weather yet. <Link href="/barn/locations">Put a location on the map</Link> to see it here.</p>;
  return (
    <div className="grid gap-1">
      <p className="flex flex-wrap items-center gap-2"><Icon name="sun" size={20} />{dots(sky.temp !== null && `${Math.round(sky.temp)}°F`, sky.text, sky.place)}</p>
      {sky.notes.map((n) => <p key={n} className="font-semibold">{n}</p>)}
    </div>
  );
}
