import type { Metadata } from "next";
import { BarnTabs } from "@/components/barn/barn-tabs";
import { PlacesBoard } from "@/components/barn/places-board";
import { TzCookie } from "@/components/care/tz-cookie";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { flagsByHorse } from "@/lib/barn-map";
import { todayIn, weekday } from "@/lib/care-dates";
import { listAssignments, listTurnout } from "@/lib/data/barn";
import { barnScope } from "@/lib/data/barn-scope";
import { placesGeo, turnoutFlags } from "@/lib/data/barn-deep";
import { callName, listHorses } from "@/lib/data/care";
import { workBarn } from "@/lib/data/work-barn";
import { BarnChoice, placeSlots } from "@features/barn-manager/server";
import { getTz } from "@core/config/tz";

export const metadata: Metadata = { title: "Stalls and pastures" };

export default async function PlacesPage() {
  const tz = await getTz();
  const today = todayIn(tz);
  const barn = await workBarn();
  const head = <><TzCookie current={tz} /><PageHeader title="Stalls and pastures" sub="Where each horse lives, who goes out together, and where each horse has been." /><BarnTabs current="places" /><BarnChoice /></>;
  if (!barn) {
    return <>{head}<EmptyState icon="farm" title="Make a farm page first" body="Stalls, pastures and turnout groups belong to your barn. Make a farm page, then come back to set them up." action={{ label: "Go to profiles", href: "/profiles" }} /></>;
  }
  const scope = await barnScope();
  const [places, assignments, turnout, horses, flagRows] = await Promise.all([placesGeo(barn.id), listAssignments(barn.id), listTurnout(barn.id), listHorses(), turnoutFlags()]);
  const more = await placeSlots();
  const states = [places.state, assignments.state, turnout.state];
  const names = horses.rows.map((h) => ({ id: h.id, name: callName(h), sex: h.sex }));
  // A horse with an open stay here counts as here, whatever its other pages say.
  const placed = new Set(assignments.rows.filter((a) => !a.endsOn).map((a) => a.animalId));
  const here = (id: string) => !scope || scope.here(id) || placed.has(id);
  const flags = Object.fromEntries(flagsByHorse(flagRows));
  return (
    <>
      {head}
      {states.includes("missing") ? <NotSwitchedOn what="Stalls and pastures" />
        : places.state === "error" ? <ErrorState title="Your stalls and pastures didn't load." body="It may be a weak signal. Reload the page to try again." />
        : <PlacesBoard places={places.rows} assignments={assignments.rows} turnout={turnout.rows} horses={names.filter((h) => here(h.id))} elsewhere={names.filter((h) => !here(h.id))} today={today} flags={flags} {...more} dow={weekday(today)} />}
    </>
  );
}
