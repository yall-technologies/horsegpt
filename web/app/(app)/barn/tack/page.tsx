import type { Metadata } from "next";
import { BarnTabs } from "@/components/barn/barn-tabs";
import { TackBoard } from "@/components/barn/tack-board";
import { TzCookie } from "@/components/care/tz-cookie";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { todayIn } from "@/lib/care-dates";
import { barnScope } from "@/lib/data/barn-scope";
import { callName, listHorses } from "@/lib/data/care";
import { listGear, photoLinks } from "@/lib/data/gear";
import { BarnChoice } from "@features/barn-manager/server";
import { getTz } from "@core/config/tz";

export const metadata: Metadata = { title: "Tack and equipment" };

export default async function TackPage() {
  const tz = await getTz();
  const scope = await barnScope();
  const [t, all] = await Promise.all([listGear(scope), listHorses()]);
  // A horse at another barn stays in the list while something here still fits it, so saving that item keeps its horse.
  const fits = new Set(t.rows.map((g) => g.animalId));
  const horses = all.rows.filter((h) => !scope || scope.here(h.id) || fits.has(h.id));
  const links = await photoLinks(t.rows.flatMap((g) => g.photos));
  return (
    <>
      <TzCookie current={tz} />
      <PageHeader title="Tack and equipment" sub="Saddles, bridles, blankets, trailer and truck: photos, value, fit, repairs, who borrowed what, and service dates." />
      <BarnTabs current="tack" />
      <BarnChoice />
      {t.state === "missing" ? <NotSwitchedOn what="Tack" />
        : t.state === "error" && t.rows.length === 0 ? <ErrorState title="Your tack didn't load." body="It may be a weak signal. Reload the page to try again." />
        : <TackBoard items={t.rows} horses={horses.map((h) => ({ id: h.id, name: callName(h) }))} today={todayIn(tz)} photos={Object.fromEntries(links)} />}
    </>
  );
}
