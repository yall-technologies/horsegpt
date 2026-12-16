import type { Metadata } from "next";
import { BarnTabs } from "@/components/barn/barn-tabs";
import { PlacesBoard } from "@/components/barn/places-board";
import { TzCookie } from "@/components/care/tz-cookie";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { todayIn } from "@/lib/care-dates";
import { listAssignments, listPlaces, listTurnout } from "@/lib/data/barn";
import { callName, getMyBarn, listHorses } from "@/lib/data/care";
import { getTz } from "@/lib/tz";

export const metadata: Metadata = { title: "Stalls and pastures" };

export default async function PlacesPage() {
  const tz = await getTz();
  const today = todayIn(tz);
  const barn = await getMyBarn();
  const head = <><TzCookie current={tz} /><PageHeader title="Stalls and pastures" sub="Where each horse lives, who goes out together, and where each horse has been." /><BarnTabs current="places" /></>;
  if (!barn) {
    return <>{head}<EmptyState icon="farm" title="Make a farm page first" body="Stalls, pastures and turnout groups belong to your barn. Make a farm page, then come back to set them up." action={{ label: "Go to profiles", href: "/profiles" }} /></>;
  }
  const [places, assignments, turnout, horses] = await Promise.all([listPlaces(barn.id), listAssignments(barn.id), listTurnout(barn.id), listHorses()]);
  const states = [places.state, assignments.state, turnout.state];
  return (
    <>
      {head}
      {states.includes("missing") ? <NotSwitchedOn what="Stalls and pastures" />
        : places.state === "error" ? <ErrorState title="Your stalls and pastures didn't load." body="It may be a weak signal. Reload the page to try again." />
        : <PlacesBoard places={places.rows} assignments={assignments.rows} turnout={turnout.rows} horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} today={today} />}
    </>
  );
}
