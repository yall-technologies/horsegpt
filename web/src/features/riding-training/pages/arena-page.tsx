import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { PlaceForm } from "../components/places/place-form";
import { SwitchedOff } from "../components/places/switched-off";
import { gpsHonesty } from "../components/places/words";
import { rideList } from "../data/lists";
import { loadRideRules } from "../data/load-rules";
import { PLACE_KINDS, listPlaces } from "../data/places";
import { getUnits } from "../data/units";

export const arenaMetadata: Metadata = { title: "Arena" };

export async function ArenaPage() {
  const rules = await loadRideRules();
  if (!rules.on.markers) return <SwitchedOff title="Arena" />;
  const [places, patterns, units] = await Promise.all([listPlaces(), rideList("pattern"), getUnits()]);
  const kindWords = new Map<string, string>(PLACE_KINDS);
  const patternWords = new Map(patterns.rows.map((p) => [p.key, p.label]));
  return (
    <>
      <PageHeader title="Arena" sub="Save the place, mark your barrels or poles by standing at them, then see the path of each run." />
      <p className="mb-4 text-muted">{gpsHonesty(units)}</p>
      {places.failed ? (
        <ErrorState title="Your places didn't load." body="Reload the page to try again." />
      ) : !places.rows.length ? (
        <EmptyState icon="pin" title="No places yet" body="Stand in your arena, give it a name below, and save the spot." />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2" aria-label="Your places">
          {places.rows.map((p) => (
            <li key={p.id}>
              <Link href={`/ride/arena/${p.id}`} className="grid min-h-14 gap-1 rounded-[16px] border border-line bg-card p-3 text-ink no-underline hover:bg-side hover:text-ink">
                <span className="font-semibold long-text">{p.name}</span>
                <span className="text-muted">{[kindWords.get(p.kind), p.pattern ? patternWords.get(p.pattern) : null].filter(Boolean).join(" · ")}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Card className="mt-5">
        <h2 className="mb-3">Save the spot you are on</h2>
        <PlaceForm kinds={PLACE_KINDS.map(([id, name]) => ({ id, name }))} patterns={patterns.rows.map((p) => ({ id: p.key, name: p.label }))}
          gps={{ samples: rules.markerSamples, ignoreM: rules.gpsIgnoreM, units }} />
      </Card>
    </>
  );
}
